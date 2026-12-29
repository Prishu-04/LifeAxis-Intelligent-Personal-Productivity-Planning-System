import { z } from 'zod';
import { entitySchemas, workspaceSchema } from './entities';
import { uuid, type UUID } from './ids';
import { instant } from './time';

export const archiveLimit = 20 * 1024 * 1024;
const recordLimit = 50000;
const legacy = z.strictObject({
  domains: entitySchemas.domains.array(), tasks: entitySchemas.tasks.array(),
  availability_windows: entitySchemas.availability_windows.array(), calendar_blocks: entitySchemas.calendar_blocks.array(),
  import_runs: entitySchemas.import_runs.array(), import_keys: entitySchemas.import_keys.array(),
});
export const phase3RecordsSchema = legacy.extend({recurrence_rules:entitySchemas.recurrence_rules.array(),recurrence_exceptions:entitySchemas.recurrence_exceptions.array(),
  planner_checkins:entitySchemas.planner_checkins.array(),plan_changes:entitySchemas.plan_changes.array(),focus_sessions:entitySchemas.focus_sessions.array(),
  roadmaps:entitySchemas.roadmaps.array(),study_modules:entitySchemas.study_modules.array(),study_topics:entitySchemas.study_topics.array()});
export const recordsSchema = legacy.extend({
  recurrence_rules:entitySchemas.recurrence_rules.array(),recurrence_exceptions:entitySchemas.recurrence_exceptions.array(),
  planner_checkins:entitySchemas.planner_checkins.array(),plan_changes:entitySchemas.plan_changes.array(),focus_sessions:entitySchemas.focus_sessions.array(),
  roadmaps:entitySchemas.roadmaps.array(),study_modules:entitySchemas.study_modules.array(),study_topics:entitySchemas.study_topics.array(),
  topic_prerequisites:entitySchemas.topic_prerequisites.array(),study_attempts:entitySchemas.study_attempts.array(),mock_tests:entitySchemas.mock_tests.array(),
  semesters:entitySchemas.semesters.array(),courses:entitySchemas.courses.array(),attendance:entitySchemas.attendance.array(),assessments:entitySchemas.assessments.array(),
});
export const emptyPlanning = () => ({recurrence_rules:[],recurrence_exceptions:[],planner_checkins:[],plan_changes:[],focus_sessions:[],roadmaps:[],study_modules:[],study_topics:[],
  topic_prerequisites:[],study_attempts:[],mock_tests:[],semesters:[],courses:[],attendance:[],assessments:[]});
export type Records = z.infer<typeof recordsSchema>;
export const snapshotSchema = z.strictObject({ workspace: workspaceSchema, records: recordsSchema });
export type Snapshot = z.infer<typeof snapshotSchema>;
const envelope = snapshotSchema.extend({
  schemaVersion: z.literal(3), exportId: uuid, exportedAt: instant, checksum: z.string().regex(/^[a-f0-9]{64}$/),
});
export type Backup = z.infer<typeof envelope>;

export function validateLinks({ workspace, records }: Snapshot) {
  const ids = new Set<UUID>([workspace.id]);
  for (const rows of Object.values(records)) for (const row of rows) {
    if (row.workspace_id !== workspace.id || ids.has(row.id)) throw Error('Duplicate ID or incorrect workspace.');
    ids.add(row.id);
  }
  const live = <T extends { deleted_at: string | null }>(rows: T[]) => rows.filter(r => !r.deleted_at);
  const domains = live(records.domains);
  if (new Set(domains.map(d => d.slug)).size !== domains.length) throw Error('Domain already exists.');
  const domainIds = new Set(domains.map(d => d.id));
  if (Object.keys(workspace.settings.mode_weights).some(key => !domainIds.has(uuid.parse(key)))) throw Error('Invalid mode domain.');
  const allDomainIds = new Set(records.domains.map(d => d.id));
  const allTasks = new Set(records.tasks.map(t => t.id));
  for (const row of [...records.tasks,...records.calendar_blocks]) {
    const link = 'task_id' in row ? row.task_id : row.parent_task_id;
    if ((row.domain_id && !allDomainIds.has(row.domain_id)) || (link && !allTasks.has(link))) throw Error('Invalid task or domain reference.');
    if (row.domain_id && !domainIds.has(row.domain_id)) throw Error('This domain is in use. Unlink its tasks and events first.');
  }
  const tasks = new Map(live(records.tasks).map(t => [t.id, t]));
  const ranks = new Set<string>();
  const checked = new Set<UUID>();
  for (const t of tasks.values()) {
    if (t.top_rank && t.status !== 'archived') {
      const key = `${t.top_date}-${t.top_rank}`;
      if (ranks.has(key)) throw Error('That priority slot is already taken. Choose a free slot.');
      ranks.add(key);
    }
    const path = new Set<UUID>();
    let id: UUID | null = t.id;
    while (id && !checked.has(id)) {
      if (path.has(id)) throw Error('A task cannot be its own ancestor.');
      path.add(id);
      const parent = tasks.get(id);
      if (!parent) throw Error('Missing parent task. Detach child tasks before moving their parent to trash.');
      id = parent.parent_task_id;
    }
    path.forEach(key => checked.add(key));
  }
  const rules=new Map(live(records.recurrence_rules).map(r=>[r.id,r]));
  const replacements=new Map<string,UUID|null>();
  for(const e of live(records.recurrence_exceptions)) {
    const key=`${e.rule_id}/${e.occurrence_key}`;
    if(!rules.has(e.rule_id)||replacements.has(key)) throw Error('Invalid or duplicate occurrence.');
    replacements.set(key,e.replacement_block_id);
  }
  for(const b of live(records.calendar_blocks)) if(b.rule_id) {
    const key=`${b.rule_id}/${b.occurrence_key}`;
    if(rules.get(b.rule_id)?.timezone!==b.timezone || replacements.get(key)!==b.id) throw Error('Invalid replacement.');
    replacements.delete(key);
  }
  if([...replacements.values()].some(Boolean)) throw Error('Missing replacement.');
  const dates=live(records.planner_checkins).map(c=>c.local_date);
  if(new Set(dates).size!==dates.length) throw Error('Duplicate daily check-in.');
  const sessions=live(records.focus_sessions);
  if(sessions.filter(s=>!s.ended_at).length>1) throw Error('A focus session is already active.');
  if(new Set(live(records.plan_changes).map(r=>r.proposal_id)).size!==live(records.plan_changes).length) throw Error('Duplicate plan proposal.');
  const roadmaps=new Set(live(records.roadmaps).map(r=>r.id));
  const modules=new Set(live(records.study_modules).map(m=>m.id));
  const topics=new Set(live(records.study_topics).map(t=>t.id));
  const topicRows=new Map(live(records.study_topics).map(t=>[t.id,t]));
  const prereqs=live(records.topic_prerequisites);
  if(prereqs.some(p=>p.topic_id===p.prerequisite_topic_id||!topics.has(p.topic_id)||!topics.has(p.prerequisite_topic_id))) throw Error('Invalid topic prerequisite.');
  const edges=new Map<UUID,UUID[]>();
  for(const p of prereqs) edges.set(p.topic_id,[...(edges.get(p.topic_id)??[]),p.prerequisite_topic_id]);
  const visiting=new Set<UUID>(),visited=new Set<UUID>();
  function visit(id:UUID) {
    if(visiting.has(id)) throw Error('Prerequisites cannot contain a cycle.');
    if(visited.has(id)) return;
    visiting.add(id);for(const next of edges.get(id)??[]) visit(next);visiting.delete(id);visited.add(id);
  }
  for(const id of topics) visit(id);
  for(const attempt of live(records.study_attempts)) if(!topics.has(attempt.topic_id)) throw Error('Attempt topic is missing.');
  for(const mock of live(records.mock_tests)) if(mock.topic_gaps.some(id=>!topics.has(id))) throw Error('Mock topic gap is missing.');
  for(const topic of topicRows.values()) if(topic.status==='mastered' && (!live(records.study_attempts).some(a=>a.topic_id===topic.id&&a.independent&&['solved','reviewed'].includes(a.result)&&!!a.notes?.trim()&&a.notes.trim().length>=30)
    || (topic.evidence?.trim().length??0)<30 || (edges.get(topic.id)??[]).some(id=>topicRows.get(id)?.status!=='mastered'))) throw Error('Mastery needs completed prerequisites, reflection and independent solved or reviewed evidence.');
  if(live(records.semesters).some(s=>s.start_date>s.end_date)) throw Error('Invalid semester date range.');
  const semesterIds=new Set(live(records.semesters).map(s=>s.id));
  const courses=new Set(live(records.courses).map(c=>c.id));
  if(live(records.courses).some(c=>!semesterIds.has(c.semester_id))) throw Error('Course semester is missing.');
  const liveCourses=new Map(live(records.courses).map(c=>[c.id,c]));
  const liveSemesters=new Map(live(records.semesters).map(s=>[s.id,s]));
  for(const rule of rules.values()) if(rule.course_id) {
    const course=liveCourses.get(rule.course_id),semester=course&&liveSemesters.get(course.semester_id);
    const first=rule.dtstart_local.slice(0,10);
    if(!semester||first<semester.start_date||first>semester.end_date) throw Error('Class recurrence must start within its semester.');
  }
  for(const a of live(records.attendance)) if(!courses.has(a.course_id)) throw Error('Attendance course is missing.');
  for(const a of live(records.assessments)) if(!courses.has(a.course_id)||(a.task_id&&!allTasks.has(a.task_id))) throw Error('Assessment link is missing.');
  if(live(records.roadmaps).some(r=>r.domain_id&&!domainIds.has(r.domain_id))||live(records.study_modules).some(m=>!roadmaps.has(m.roadmap_id))||live(records.study_topics).some(t=>!modules.has(t.module_id))) throw Error('Invalid topic ancestry.');
  for(const s of sessions) if((s.topic_id&&!topics.has(s.topic_id))||(s.task_id&&!allTasks.has(s.task_id))||(s.domain_id&&!domainIds.has(s.domain_id))) throw Error('Missing focus link.');
  const courseIds=new Set(live(records.courses).map(c=>c.id));
  for (const b of [...live(records.calendar_blocks),...rules.values()]) {
    if ((b.task_id && !tasks.has(b.task_id)) || (b.domain_id && !domainIds.has(b.domain_id))) throw Error('Calendar link is missing. Keep linked tasks until detached.');
    if(b.course_id&&!courseIds.has(b.course_id))throw Error('Calendar course is missing.');
  }
  const runs = new Set(live(records.import_runs).map(r => r.id));
  const imported = new Set<string>();
  const available=new Set([...allTasks,...records.roadmaps.map(r=>r.id),...records.study_modules.map(r=>r.id),...records.study_topics.map(r=>r.id),...records.semesters.map(r=>r.id),...records.courses.map(r=>r.id),...records.assessments.map(r=>r.id)]);
  for (const k of records.import_keys) {
    const key=`${k.source_kind}/${k.entity_type}/${k.external_key}`;
    if (!runs.has(k.import_run_id) || !available.has(k.entity_id) || imported.has(key)) throw Error('Invalid or duplicate import reference.');
    imported.add(key);
  }
}

async function digest(payload: object) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, n => n.toString(16).padStart(2, '0')).join('');
}

export async function exportBackup(data: Snapshot, exportId: UUID, exportedAt: z.infer<typeof instant>) {
  const payload = { ...snapshotSchema.parse(data), schemaVersion: 3 as const, exportId, exportedAt };
  validateLinks(payload);
  if (Object.values(payload.records).reduce((sum, rows) => sum+rows.length,0) > recordLimit) throw Error('Backup exceeds the 50,000 record restore limit.');
  const json = JSON.stringify({ ...payload, checksum: await digest(payload) });
  if (new Blob([json]).size > archiveLimit) throw Error('Backup exceeds the 20 MiB restore limit. No data changed.');
  return json;
}

export async function previewRestore(json: string): Promise<Backup> {
  if (new Blob([json]).size > archiveLimit) throw Error('Backup exceeds 20 MiB.');
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { throw Error('Could not read this JSON file.'); }
  if (raw && typeof raw === 'object' && 'records' in raw && raw.records && typeof raw.records === 'object') {
    const count = Object.values(raw.records).reduce((sum: number, rows: unknown) => sum + (Array.isArray(rows) ? rows.length : 0),0);
    if (count > recordLimit) throw Error('Backup exceeds 50,000 records.');
  }
  const v3=envelope.extend({schemaVersion:z.literal(3)});
  const result = z.union([v3,envelope.extend({schemaVersion:z.literal(2),records:phase3RecordsSchema}),envelope.extend({schemaVersion:z.literal(1),records:legacy})]).safeParse(raw);
  if (!result.success) throw Error('Invalid backup format, fields or schema version. Use a LifeAxis v1, v2 or v3 export.');
  const { checksum, ...payload } = result.data;
  if (checksum !== await digest(payload)) throw Error('Checksum mismatch. Choose an intact backup.');
  const data=v3.parse({...result.data,schemaVersion:3,records:{...emptyPlanning(),...payload.records}});
  validateLinks(data);
  return data;
}
