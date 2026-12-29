import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { LocalRepository } from '../../src/lib/repository';
import { backup, initialWorkspace, newId, restore, writeTask } from '../../src/features/local/service';
import { blankTask, dateAt, daySummary, parseQuickAdd } from '../../src/domain/planner';
import { localDate, instant } from '../../src/domain/time';
import { previewRestore } from '../../src/domain/archive';
import { clock } from '../fixtures/synthetic';
import type { TaskFields } from '../../src/domain/entities';

async function setup() {
  const data = initialWorkspace();
  const repo = new LocalRepository(data.workspace.id,clock);
  await repo.initialize(data);
  return repo;
}
const create = (fields: TaskFields) => ({ entity_type: 'tasks' as const, record_id: newId(), expected_local_revision: 0,
  base_version: 0 as const, action: 'create' as const, fields });
const today = localDate.parse('2027-01-01');

it('rolls back prior writes, operation and revisions after a conflicting rank', async () => {
  const repo = await setup();
  const before = await repo.snapshot();
  const fields = { ...blankTask('Sample'), top_rank: 1, top_date: today };
  const operation_id = newId();
  await expect(repo.commit({workspace_id: repo.workspace_id, operation_id, operations:[create(fields),create(fields)]})).rejects.toThrow(/slot/);
  expect(await repo.snapshot()).toEqual(before);
  await repo.commit({workspace_id: repo.workspace_id, operation_id, operations:[create(fields),create({...fields,top_rank:2}),create({...fields,top_rank:3})]});
  await expect(repo.commit({workspace_id: repo.workspace_id, operation_id:newId(), operations:[create({...fields,top_rank:4})]})).rejects.toThrow();
  expect((await repo.list('tasks',{})).items).toHaveLength(3);
  repo.close();
});

it('rejects stale edits, cycles, invalid fields and cross-workspace batches', async () => {
  const repo = await setup();
  const first = create(blankTask('Parent'));
  const second = create({...blankTask('Child'),parent_task_id:first.record_id});
  const add = (workspace_id = repo.workspace_id) => repo.commit({workspace_id,operation_id:newId(),operations:[first,second]});
  await expect(add(newId())).rejects.toThrow();
  await add();
  const state = await repo.snapshot();
  const parent = (await repo.get('tasks',first.record_id))!;
  await expect(writeTask(repo,state,parent,{...first.fields,parent_task_id:second.record_id})).rejects.toThrow(/ancestor/);
  await expect(writeTask(repo,state,parent,'delete')).rejects.toThrow(/Detach/);
  await writeTask(repo,state,parent,blankTask('Edited'));
  await expect(writeTask(repo,state,parent,first.fields)).rejects.toThrow(/changed/);
  expect((await repo.snapshot()).revisions[parent.id]).toBe(2);
  for (const invalid of [{estimated_min:0},{title:' '},{due_date:'2027-02-29'},{priority:'urgent'},{_local_rev:1},{domain_id:newId()}]) {
    const op = create(first.fields);
    Object.assign(op.fields = {...first.fields}, invalid);
    await expect(repo.commit({workspace_id:repo.workspace_id,operation_id:newId(),operations:[op]})).rejects.toThrow();
  }
  repo.close();
});

it('checks integrity and restores a separate database with provenance', async () => {
  const repo = await setup();
  await writeTask(repo,await repo.snapshot(),undefined,blankTask('Example'));
  const json = await backup(repo);
  await expect(previewRestore(json.replace('Example','Modified'))).rejects.toThrow(/Checksum/);
  const copy = new LocalRepository(await restore(json),clock);
  const snapshot = await copy.snapshot();
  expect(copy.workspace_id).not.toBe(repo.workspace_id);
  expect(snapshot.records.import_keys).toHaveLength(1);
  await writeTask(copy,snapshot,snapshot.records.tasks[0],'delete');
  expect((await copy.list('tasks',{})).items).toHaveLength(0);
  expect((await repo.list('tasks',{})).items).toHaveLength(1);
  repo.close(); copy.close();
});

it('uses the workspace day and previews ambiguity without inferring a deadline', () => {
  expect(dateAt(instant.parse('2026-12-31T20:00:00Z'),'Asia/Kolkata')).toBe(today);
  expect(parseQuickAdd('Review notes for 45 minutes tomorrow',today).draft).toMatchObject({title:'Review notes',estimated_min:45,due_date:'2027-01-02'});
  expect(parseQuickAdd('GATE at 6',today).ambiguous).toHaveLength(1);
  expect(daySummary(initialWorkspace(),clock.now()).minutes).toBe(600);
});
