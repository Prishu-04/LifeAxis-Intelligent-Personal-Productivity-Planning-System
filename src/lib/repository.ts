import Dexie, { liveQuery, type Table } from 'dexie';
import { z } from 'zod';
import { breakpoint, defaultDashboard, layoutSchema, type Breakpoint, type Layout } from '../domain/dashboard';
import { recordsSchema, snapshotSchema, validateLinks, type Snapshot } from '../domain/archive';
import { entitySchemas, workspaceSchema, type EntityMap, type RecordType, type Workspace } from '../domain/entities';
import { uuid, type UUID } from '../domain/ids';
import { commonColumns, version } from '../domain/schemas/common';
import type { ListQuery, LocalCommandBatch, LocalCommitResult, Repository } from '../domain/ports';
import type { Clock, Instant } from '../domain/time';
import { calendarStamp, checkCalendar } from '../domain/calendar';

export type State = Snapshot & { revisions: Readonly<Record<string, number>> };
type Revision = { id: UUID; revision: number };
const recordType = recordsSchema.keyof();
const keys = recordType.options;
const operation = z.strictObject({
  entity_type: recordType, record_id: uuid, expected_local_revision: version, base_version: version,
  action: z.enum(['create','update','delete','restore']), fields: z.record(z.string(),z.unknown()).optional(),
});
const batchSchema = z.strictObject({ workspace_id: uuid, operation_id: uuid, operations: operation.array().min(1) });

export class LocalRepository implements Repository {
  private db: Dexie;
  private revisions: Table<Revision, UUID>;
  private workspaces: Table<Workspace, UUID>;

  constructor(readonly workspace_id: UUID, private clock: Clock) {
    this.db = new Dexie(`lifeaxis-${uuid.parse(workspace_id)}`);
    this.db.version(1).stores({
      workspaces: 'id', domains: 'id,slug', tasks: 'id,status,domain_id,parent_task_id,due_at,due_date,[status+due_date],[top_date+top_rank]',
      availability_windows: 'id,*weekdays', calendar_blocks: 'id,start_at,start_date,task_id',
      recurrence_rules: 'id', recurrence_exceptions: 'id,rule_id', planner_checkins: 'id,local_date', focus_sessions: 'id,started_at',
      revisions: 'id', operations: 'id', outbox: 'batch_id,next_retry_at',
    });
    this.db.version(2).stores({ import_runs: 'id,source_checksum', import_keys: 'id,&[source_kind+external_key+entity_type]' });
    this.db.version(3).stores({plan_changes:'id,proposal_id',focus_sessions:'id,started_at,status',roadmaps:'id',study_modules:'id,roadmap_id',study_topics:'id,module_id',
      recurrence_exceptions:'id,rule_id,[rule_id+occurrence_key]',calendar_blocks:'id,start_at,start_date,task_id,rule_id'});
    this.db.version(4).stores({topic_prerequisites:'id,topic_id,prerequisite_topic_id,[topic_id+prerequisite_topic_id]',study_attempts:'id,topic_id,occurred_at,kind',
      mock_tests:'id,kind,occurred_at',semesters:'id,start_date,end_date',courses:'id,semester_id,code',attendance:'id,course_id,occurred_on,status',assessments:'id,course_id,due_at,due_date,task_id',
      study_modules:'id,roadmap_id,source_key',study_topics:'id,module_id,source_key,status,next_review',import_runs:'id,source_checksum,source_kind',import_keys:'id,&[source_kind+external_key+entity_type]'});
    this.db.version(5).stores({goals:'id,parent_goal_id,domain_id,period,status,due_date',goal_checkins:'id,goal_id,local_date,[goal_id+local_date]',projects:'id,status,domain_id,due_date',
      papers:'id,stage,project_id',literature_items:'id,paper_id,doi',experiments:'id,paper_id,status,run_at',research_assets:'id,paper_id,experiment_id,kind',conference_submissions:'id,paper_id,status,deadline_at,deadline_date',
      research_feedback:'id,paper_id,received_at',opportunities:'id,stage,deadline_at,deadline_date',application_events:'id,opportunity_id,scheduled_at,local_date,kind',entity_links:'id,from_type,from_id,to_type,to_id,[from_type+from_id],[to_type+to_id]'});
    this.db.version(6).stores({workspaces:'id'}).upgrade(async tx=>{
      const table=tx.table<Workspace,UUID>('workspaces');
      const workspace=await table.get(this.workspace_id);
      if(workspace && !workspace.settings.dashboard_layouts) {
        await table.update(this.workspace_id,{'settings.dashboard_layouts':defaultDashboard()});
      }
    });
    this.revisions = this.db.table('revisions');
    this.workspaces = this.db.table('workspaces');
  }
  private table<T extends RecordType>(type: T): Table<EntityMap[T], UUID> {
    return this.db.table(recordType.parse(type));
  }
  close() { this.db.close(); }

  async initialize(input: Snapshot) {
    const snapshot = snapshotSchema.parse(input);
    snapshot.workspace.settings.dashboard_layouts ??= defaultDashboard();
    if (snapshot.workspace.id !== this.workspace_id) throw Error('Workspace mismatch.');
    validateLinks(snapshot);
    await this.db.transaction('rw', this.db.tables, async () => {
      await this.workspaces.add(snapshot.workspace);
      const ids = [this.workspace_id];
      for (const key of keys) {
        const rows = snapshot.records[key];
        await this.table(key).bulkAdd(rows);
        ids.push(...rows.map(row => row.id));
      }
      await this.revisions.bulkAdd(ids.map(id => ({ id, revision: 1 })));
    });
  }

  private async read(): Promise<State> {
    const workspace = await this.workspaces.get(this.workspace_id);
    if (!workspace) throw Error('Workspace data unavailable. Restore a backup to recover.');
    const entries = await Promise.all(keys.map(async key => [key, await this.table(key).toArray()]));
    const data = snapshotSchema.parse({ workspace, records: Object.fromEntries(entries) });
    const revisions = Object.freeze(Object.fromEntries((await this.revisions.toArray()).map(r => [r.id, r.revision])));
    return { ...data, revisions };
  }
  snapshot() { return this.db.transaction('r', this.db.tables, () => this.read()); }
  subscribe(next: (state: State) => void, error: (reason: unknown) => void) {
    return liveQuery(() => this.snapshot()).subscribe({ next, error });
  }
  async get<T extends RecordType>(type: T, id: UUID) {
    const row = await this.table(type).get(id);
    return row && !row.deleted_at ? row : null;
  }
  async list<T extends RecordType>(type: T, query: ListQuery<T>) {
    const offset = z.int().nonnegative().parse(Number(query.cursor ?? 0));
    const limit = z.int().min(1).max(500).parse(query.limit ?? 100);
    const rows = await this.table(type).filter(row => (query.include_deleted || !row.deleted_at)
      && Object.entries(query.filters ?? {}).every(([k,v]) => Reflect.get(row,k) === v)).toArray();
    const sort = query.sort;
    if (sort) rows.sort((a,b) => String(a[sort]).localeCompare(String(b[sort]),'en',{numeric:true}));
    return { items: rows.slice(offset,offset+limit), next_cursor: rows.length > offset+limit ? String(offset+limit) : null };
  }

  commit(input: LocalCommandBatch) { return this.transact(()=>input); }

  async editCalendar(expected:number,build:(state:State,at:Instant)=>LocalCommandBatch,confirmed?:UUID) {
    return this.write(build,{expected,confirmed});
  }

  async undoCalendar(id:UUID) {
    return this.db.transaction('rw',this.db.tables,async()=>{
      const store=this.db.table('operations');
      const log=z.strictObject({id:z.literal('calendar-undo'),operation_id:uuid,expected:z.int(),inverse:operation.array().min(1)}).parse(await store.get('calendar-undo'));
      if(log.operation_id!==id || log.inverse.some(op=>!['calendar_blocks','recurrence_rules','recurrence_exceptions'].includes(op.entity_type))) throw Error('Calendar changed. Cannot undo.');
      await this.write(()=>({workspace_id:this.workspace_id,operation_id:crypto.randomUUID(),operations:log.inverse}),{expected:log.expected,undo:true});
      await store.delete('calendar-undo');
    });
  }

  transact(build:(state:State,at:Instant)=>LocalCommandBatch) {return this.write(build);}

  private async write(build:(state:State,at:Instant)=>unknown,calendar?:{expected:number;undo?:boolean;confirmed?:UUID}): Promise<LocalCommitResult> {
    return this.db.transaction('rw', this.db.tables, async () => {
      const state=await this.read();
      if(calendar && calendarStamp(state)!==calendar.expected) throw Error('Calendar changed. Reopen the event or preview.');
      const inverse:z.infer<typeof operation>[]=[];
      const now = this.clock.now();
      const batch=batchSchema.parse(build(state,now));
      if(batch.workspace_id!==this.workspace_id) throw Error('Workspace mismatch.');
      await this.db.table('operations').add({ id: batch.operation_id });
      const revisions: LocalCommitResult['revisions'][number][] = [];
      const seen = new Set<UUID>();
      for (const op of batch.operations) {
        const { entity_type: type, record_id: id, fields, action } = op;
        if (seen.has(id)) throw Error('Duplicate operation for a record.');
        seen.add(id);
        const table = this.table(type);
        const old = await table.get(id);
        if(calendar && !calendar.undo) {
          if(!['calendar_blocks','recurrence_rules','recurrence_exceptions'].includes(type)) throw Error('Invalid calendar change.');
          const before=Object.fromEntries(Object.entries(old??{}).filter(([key])=>!(key in commonColumns.shape)));
          inverse.push({...op,expected_local_revision:op.expected_local_revision+1,action:action==='create'?'delete':action==='delete'?'restore':'update',fields:action==='update'?before:undefined});
        }
        if(type==='focus_sessions' && old && 'ended_at' in old && old.ended_at) throw Error('Session already ended.');
        const rev = await this.revisions.get(id);
        if ((action === 'create') !== !old || !!old !== !!rev || (rev?.revision ?? 0) !== op.expected_local_revision ||
          (old?.version ?? 0) !== op.base_version || !!old?.deleted_at !== (action === 'restore')) {
          throw Error('This record changed. Reopen it before saving.');
        }
        if ((action === 'create' || action === 'update') !== !!fields || Object.keys(fields ?? {}).some(k => k in commonColumns.shape)) {
          throw Error('Invalid mutation fields.');
        }
        const row = entitySchemas[type].parse({ ...old, ...fields, workspace_id: this.workspace_id, id,
          version: op.base_version, created_at: old?.created_at ?? now, updated_at: now, deleted_at: action === 'delete' ? now : null });
        await table.put(row);
        const revision = version.parse(op.expected_local_revision + 1);
        await this.revisions.put({ id, revision });
        revisions.push({ entity_type: type, record_id: id, local_revision: revision });
      }
      const after=await this.read();
      validateLinks(after);
      if(calendar && !calendar.undo){
        checkCalendar(state,after,seen,calendar.confirmed);
        await this.db.table('operations').put({id:'calendar-undo',operation_id:batch.operation_id,expected:calendarStamp(after),inverse});
      }
      return { operation_id: batch.operation_id, revisions };
    });
  }

  async saveLayout(screen:Breakpoint, layout:Layout, expected:number) {
    const key=breakpoint.parse(screen);
    const rows=layoutSchema.parse(layout);
    await this.db.transaction('rw',this.workspaces,this.revisions,async()=>{
      const workspace=await this.workspaces.get(this.workspace_id);
      const revision=await this.revisions.get(this.workspace_id);
      if(!workspace || !revision || revision.revision!==expected) throw Error('Workspace changed. Close and reopen Customize to load the latest layout.');
      const layouts=workspace.settings.dashboard_layouts ?? defaultDashboard();
      layouts[key]=rows;
      workspace.settings.dashboard_layouts=layouts;
      workspace.updated_at=this.clock.now();
      await this.workspaces.put(workspaceSchema.parse(workspace));
      await this.revisions.put({id:this.workspace_id,revision:version.parse(expected+1)});
    });
  }

  async configure(input: Workspace, expected: number, windows: EntityMap['availability_windows'][], domains: EntityMap['domains'][]) {
    return this.db.transaction('rw', this.db.tables, async () => {
      const old = await this.workspaces.get(this.workspace_id);
      if (!old || input.id !== old.id || (await this.revisions.get(old.id))?.revision !== expected) throw Error('Settings changed. Reload before saving.');
      const now = this.clock.now();
      await this.workspaces.put(workspaceSchema.parse({ ...input, created_at: old.created_at, updated_at: now, version: old.version }));
      await this.revisions.put({ id: old.id, revision: expected+1 });
      for (const type of ['availability_windows','domains'] as const) {
        const table = this.table(type);
        const rows = type === 'domains' ? domains : windows;
        const existing = await table.toArray();
        const removed = existing.filter(r => !r.deleted_at && !rows.some(item => item.id === r.id));
        for (const row of [...rows, ...removed]) {
          const prior = existing.find(r => r.id === row.id);
          const rev = await this.revisions.get(row.id);
          if (prior?.deleted_at || (!!rev !== !!prior)) throw Error('Invalid settings reference.');
          await table.put(entitySchemas[type].parse({ ...row, created_at: prior?.created_at ?? now, updated_at: now,
            deleted_at: removed.includes(row) ? now : null, version: prior?.version ?? 0 }));
          await this.revisions.put({ id: row.id, revision: (rev?.revision ?? 0)+1 });
        }
      }
      validateLinks(await this.read());
    });
  }
}
