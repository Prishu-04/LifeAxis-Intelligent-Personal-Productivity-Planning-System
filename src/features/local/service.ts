import Dexie from 'dexie';
import { z } from 'zod';
import { emptyPlanning, exportBackup, previewRestore, type Snapshot } from '../../domain/archive';
import { taskFields, type Task, type TaskFields } from '../../domain/entities';
import { uuid, type UUID } from '../../domain/ids';
import { defaultSettings } from '../../domain/planner';
import { instant } from '../../domain/time';
import { LocalRepository, type State } from '../../lib/repository';

export const newId = () => uuid.parse(crypto.randomUUID());
export const now = () => instant.parse(new Date().toISOString());
export function message(error: unknown) {
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    return `${issue?.path.join(' ') ?? ''} ${issue?.message ?? 'Check the form.'}`;
  }
  return error instanceof Error && error.name === 'Error' ? error.message : 'Local storage failed. Check browser storage and try again.';
}

export function columns(workspace_id: UUID) {
  const timestamp = now();
  return { workspace_id, id: newId(), version: 0, created_at: timestamp, updated_at: timestamp, deleted_at: null };
}
export function initialWorkspace(): Snapshot {
  const id = newId();
  const timestamp = now();
  return {
    workspace: { id, name: 'My workspace', owner_id: null, created_at: timestamp, updated_at: timestamp, deleted_at: null,
      version: 0, timezone: 'Asia/Kolkata', locale: 'en-IN', currency: 'INR', week_start: 1,
      enabled_modules: ['tasks','calendar'], settings: defaultSettings() },
    records: { ...emptyPlanning(), tasks: [], calendar_blocks: [], import_keys: [], import_runs: [],
      domains: ['Study','University','Research','Projects','Career','Wellness','Personal'].map((name,i) => ({
        ...columns(id), name, slug: name.toLowerCase(), color: ['#818CF8','#FBBF24','#B0A4FF','#60A5FA','#34D399','#2DD4BF','#A9B8CA'][i] ?? '#2DD4BF', sort_order: i, active: true,
      })),
      availability_windows: [{ ...columns(id), label: 'Available', weekdays: [1,2,3,4,5,6,7], start_local: '08:00', end_local: '18:00',
        start_date: null, end_date: null, is_protected: false }],
    },
  };
}

function catalog() {
  const db = new Dexie('lifeaxis-catalog');
  db.version(1).stores({ workspaces: 'id', preferences: 'key' });
  return db;
}
export type Entry = { id: UUID; name: string };
export async function directory() {
  const db = catalog();
  try {
    return await db.transaction('r', db.tables, async () => {
      const entries = await db.table<Entry>('workspaces').toArray();
      const pref = await db.table<{ id: UUID }>('preferences').get('current');
      const id = pref ? uuid.parse(pref.id) : entries[0]?.id;
      return { entries, repository: id ? new LocalRepository(id,{now}) : null };
    });
  } finally { db.close(); }
}
export async function activate(entry: Entry, switchTo = true) {
  const db = catalog();
  try {
    await db.transaction('rw',db.tables,async () => {
      await db.table('workspaces').put({ id: uuid.parse(entry.id), name: entry.name });
      if (switchTo) await db.table('preferences').put({ key: 'current', id: entry.id });
    });
  } finally { db.close(); }
}
export async function createWorkspace(snapshot: Snapshot) {
  const repo = new LocalRepository(snapshot.workspace.id,{now});
  try {
    await repo.initialize(snapshot);
    await activate(snapshot.workspace);
  } finally { repo.close(); }
}

export async function backup(repo: LocalRepository) {
  const { workspace, records } = await repo.snapshot();
  return exportBackup({ workspace, records }, newId(), now());
}

export async function restore(json: string) {
  const { workspace, records, checksum, exportId } = await previewRestore(json);
  const id = newId();
  for (const rows of Object.values(records)) for (const row of rows) {
    row.workspace_id = id;
    row.version = 0;
  }
  const run = columns(id);
  records.import_runs.push({ ...run, source_kind: 'workspace_json', source_checksum: checksum,
    started_at: run.created_at, completed_at: now(), status: 'committed', summary: { export_id: exportId, tasks: records.tasks.length } });
  const known = new Set(records.import_keys.map(k => k.external_key));
  for (const task of records.tasks) if (!known.has(task.id)) records.import_keys.push({ ...columns(id),
    source_kind: 'workspace_json', external_key: task.id, entity_id: task.id, entity_type: 'tasks', import_run_id: run.id });
  await createWorkspace({ workspace: { ...workspace, id, version: 0, name: `${workspace.name.slice(0,185)} (restored)` }, records });
  return id;
}

export function editable(t: Task): TaskFields {
  return taskFields.parse(Object.fromEntries(Object.entries(t).filter(([key]) => Object.hasOwn(taskFields.shape,key))));
}
export function writeTask(repo: LocalRepository, state: State, task: Task | undefined, change: TaskFields | 'delete' | 'restore') {
  const record_id = task?.id ?? newId();
  const base = { entity_type: 'tasks' as const, record_id, expected_local_revision: state.revisions[record_id] ?? 0, base_version: task?.version ?? 0 };
  return repo.commit({ workspace_id: state.workspace.id, operation_id: newId(), operations: [
    typeof change === 'string' ? { ...base, action: change } : task ? { ...base, action: 'update', fields: taskFields.parse(change) }
      : { ...base, action: 'create', base_version: 0, fields: taskFields.parse(change) },
  ] });
}
