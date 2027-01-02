import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { expect, it } from 'vitest';
import { LocalRepository } from '../../src/lib/repository';
import { backup, initialWorkspace, newId, restore, writeTask } from '../../src/features/local/service';
import { blankTask, dateAt, daySummary, parseQuickAdd } from '../../src/domain/planner';
import { localDate, instant } from '../../src/domain/time';
import { exportBackup, previewRestore } from '../../src/domain/archive';
import { defaultDashboard, moveWidget } from '../../src/domain/dashboard';
import { clock } from '../fixtures/synthetic';
import { commitImport, previewImport } from '../../src/features/local/import';
import { checksum, parseStudySource } from '../../src/domain/study-import';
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

it('restores an older v4 archive before adding layout defaults, then round trips custom layouts',async()=>{
  const legacy=initialWorkspace();
  delete legacy.workspace.settings.dashboard_layouts;
  const json=await exportBackup(legacy,newId(),clock.now());
  expect(json).not.toContain('dashboard_layouts');
  const repo=new LocalRepository(await restore(json),clock);
  const before=await repo.snapshot();
  const defaults=defaultDashboard();
  expect(before.workspace.settings.dashboard_layouts).toEqual(defaults);
  const custom=moveWidget(defaults.desktop,0,3);
  custom[0]={...custom[0]!,size:'wide'};
  const revision=before.revisions[repo.workspace_id]!;
  await repo.saveLayout('desktop',custom,revision);
  await expect(repo.saveLayout('mobile',defaults.mobile,revision)).rejects.toThrow(/changed/);
  for(const invalid of [custom.slice(1),custom.map(()=>custom[0]!),custom.map(r=>({...r,hidden:true}))]) {
    await expect(repo.saveLayout('desktop',invalid,revision+1)).rejects.toThrow();
  }
  const after=await repo.snapshot();
  expect(after.records).toEqual(before.records);
  expect(after.revisions).toEqual({...before.revisions,[repo.workspace_id]:revision+1});
  const copy=new LocalRepository(await restore(await backup(repo)),clock);
  expect((await copy.snapshot()).workspace.settings.dashboard_layouts).toEqual({...defaults,desktop:custom});
  repo.close();copy.close();
});

it('upgrades a v5 database once without rewriting revisions or pending work',async()=>{
  const {workspace}=initialWorkspace();
  delete workspace.settings.dashboard_layouts;
  const db=new Dexie(`lifeaxis-${workspace.id}`);
  const pending={batch_id:newId(),state:'pending'};
  db.version(5).stores({workspaces:'id',revisions:'id',outbox:'batch_id'});
  await db.table('workspaces').add(workspace);
  await db.table('revisions').add({id:workspace.id,revision:7});
  await db.table('outbox').add(pending);
  db.close();
  const repo=new LocalRepository(workspace.id,clock);
  const state=await repo.snapshot();
  expect(state.workspace).toEqual({...workspace,settings:{...workspace.settings,dashboard_layouts:defaultDashboard()}});
  expect(state.revisions[workspace.id]).toBe(7);
  repo.close();
  const reopened=new Dexie(`lifeaxis-${workspace.id}`);
  await reopened.open();
  expect(reopened.verno).toBe(7);
  expect(await reopened.table('outbox').toArray()).toEqual([pending]);
  reopened.close();
});

it('preserves a synthetic pre-upgrade workspace, imported links and trash through v4 restore', async () => {
  const data = initialWorkspace();
  data.workspace.week_start = 7;
  data.workspace.name = 'Synthetic upgrade fixture';
  const repo = new LocalRepository(data.workspace.id,clock);
  const csv = 'title,date,start_time,end_time,source_key\nSynthetic review,2027-01-06,10:00,10:30,fixture-1';
  const hash = await checksum(csv);
  const preview = (store:LocalRepository) => previewImport(store,'fixture.csv',hash,parseStudySource('fixture.csv',csv));
  let copy:LocalRepository|undefined;
  try {
    await repo.initialize(data);
    await commitImport(repo,await preview(repo));
    await writeTask(repo,await repo.snapshot(),undefined,blankTask('Synthetic trash'));
    const state = await repo.snapshot();
    const trash = state.records.tasks.find(t=>t.title==='Synthetic trash')!;
    await writeTask(repo,state,trash,'delete');
    const before = await repo.snapshot();
    const json = await backup(repo);
    const archive = await previewRestore(json);
    expect(archive.schemaVersion).toBe(4);
    expect(archive.records).toEqual(before.records);
    copy = new LocalRepository(await restore(json),clock);
    const restored = await copy.snapshot();
    expect(restored.workspace.week_start).toBe(7);
    expect(restored.workspace.id).not.toBe(before.workspace.id);
    const block = before.records.calendar_blocks[0]!;
    expect(restored.records.calendar_blocks).toEqual([{...block,workspace_id:copy.workspace_id}]);
    expect(restored.records.tasks.find(t=>t.id===block.task_id)?.title).toBe('Synthetic review');
    expect(restored.records.tasks.find(t=>t.id===trash.id)?.deleted_at).toBeTruthy();
    expect((await preview(copy)).duplicates).toBe(1);
    expect(await repo.snapshot()).toEqual(before);
  } finally {copy?.close();repo.close();}
});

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
    const op = create({...first.fields});
    Object.assign(op.fields, invalid);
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

it('adds the v2 provenance stores without replacing the v1 workspace, tasks or pending outbox',async () => {
  const {workspace} = initialWorkspace();
  const id = newId();
  const db = new Dexie(`lifeaxis-${workspace.id}`);
  db.version(1).stores({workspaces:'id',tasks:'id',revisions:'id',outbox:'batch_id'});
  await db.table('workspaces').add(workspace);
  await db.table('tasks').add({...blankTask('Earlier version'), id, workspace_id:workspace.id, created_at:clock.now(), updated_at:clock.now(), deleted_at:null, version:0});
  await db.table('revisions').bulkAdd([{id:workspace.id,revision:1},{id,revision:2}]);
  await db.table('outbox').add({batch_id:id,state:'pending'});
  db.close();
  const repo = new LocalRepository(workspace.id,clock);
  const snapshot = await repo.snapshot();
  expect(snapshot.records.import_runs).toEqual([]);
  expect(snapshot.workspace.settings.dashboard_layouts).toEqual(defaultDashboard());
  expect(snapshot.records.tasks[0]?.title).toBe('Earlier version');
  expect(snapshot.revisions[id]).toBe(2);
  repo.close();
  const reopened = new Dexie(`lifeaxis-${workspace.id}`);
  await reopened.open();
  expect(await reopened.table('outbox').get(id)).toMatchObject({state:'pending'});
  reopened.close();
});

it('uses the workspace day and previews ambiguity without inferring a deadline', () => {
  expect(dateAt(instant.parse('2026-12-31T20:00:00Z'),'Asia/Kolkata')).toBe(today);
  expect(parseQuickAdd('Review notes for 45 minutes tomorrow',today).draft).toMatchObject({title:'Review notes',estimated_min:45,due_date:'2027-01-02'});
  expect(parseQuickAdd('GATE at 6',today).ambiguous).toHaveLength(1);
  expect(daySummary(initialWorkspace(),clock.now()).minutes).toBe(600);
});
