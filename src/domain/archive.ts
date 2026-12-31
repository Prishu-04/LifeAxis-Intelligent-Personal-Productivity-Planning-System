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
export const phase4RecordsSchema = legacy.extend({
  recurrence_rules:entitySchemas.recurrence_rules.array(),recurrence_exceptions:entitySchemas.recurrence_exceptions.array(),
  planner_checkins:entitySchemas.planner_checkins.array(),plan_changes:entitySchemas.plan_changes.array(),focus_sessions:entitySchemas.focus_sessions.array(),
  roadmaps:entitySchemas.roadmaps.array(),study_modules:entitySchemas.study_modules.array(),study_topics:entitySchemas.study_topics.array(),
  topic_prerequisites:entitySchemas.topic_prerequisites.array(),study_attempts:entitySchemas.study_attempts.array(),mock_tests:entitySchemas.mock_tests.array(),
  semesters:entitySchemas.semesters.array(),courses:entitySchemas.courses.array(),attendance:entitySchemas.attendance.array(),assessments:entitySchemas.assessments.array(),
});
export const recordsSchema=phase4RecordsSchema.extend({goals:entitySchemas.goals.array(),goal_checkins:entitySchemas.goal_checkins.array(),projects:entitySchemas.projects.array(),papers:entitySchemas.papers.array(),
  literature_items:entitySchemas.literature_items.array(),experiments:entitySchemas.experiments.array(),research_assets:entitySchemas.research_assets.array(),conference_submissions:entitySchemas.conference_submissions.array(),
  research_feedback:entitySchemas.research_feedback.array(),opportunities:entitySchemas.opportunities.array(),application_events:entitySchemas.application_events.array(),entity_links:entitySchemas.entity_links.array()});
export const emptyPlanning = () => ({recurrence_rules:[],recurrence_exceptions:[],planner_checkins:[],plan_changes:[],focus_sessions:[],roadmaps:[],study_modules:[],study_topics:[],
  topic_prerequisites:[],study_attempts:[],mock_tests:[],semesters:[],courses:[],attendance:[],assessments:[],goals:[],goal_checkins:[],projects:[],papers:[],literature_items:[],experiments:[],research_assets:[],
  conference_submissions:[],research_feedback:[],opportunities:[],application_events:[],entity_links:[]});
export type Records = z.infer<typeof recordsSchema>;
export const snapshotSchema = z.strictObject({ workspace: workspaceSchema, records: recordsSchema });
export type Snapshot = z.infer<typeof snapshotSchema>;
const envelope = snapshotSchema.extend({
  schemaVersion: z.literal(4), exportId: uuid, exportedAt: instant, checksum: z.string().regex(/^[a-f0-9]{64}$/),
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
  const liveGoals=new Map(live(records.goals).map(g=>[g.id,g]));
  const liveProjects=new Map(live(records.projects).map(p=>[p.id,p]));
  const livePapers=new Map(live(records.papers).map(p=>[p.id,p]));
  const allPapers=new Set(records.papers.map(p=>p.id));
  for (const row of [...records.tasks,...records.calendar_blocks]) {
    const link = 'task_id' in row ? row.task_id : row.parent_task_id;
    if ((row.domain_id && !allDomainIds.has(row.domain_id)) || (link && !allTasks.has(link))) throw Error('Invalid task or domain reference.');
    if (row.domain_id && !domainIds.has(row.domain_id)) throw Error('This domain is in use. Unlink its tasks and events first.');
  }
  for(const task of live(records.tasks)) {
    if(task.goal_id&&!liveGoals.has(task.goal_id)) throw Error('Task goal is missing. Detach linked tasks before deleting a goal.');
    if(task.project_id&&!liveProjects.has(task.project_id)) throw Error('Task project is missing. Detach linked tasks before deleting a project.');
  }
  const goalEdges=new Map<UUID,UUID[]>();
  for(const goal of liveGoals.values()) {
    if(goal.domain_id&&!domainIds.has(goal.domain_id)) throw Error('Goal domain is missing.');
    if(goal.parent_goal_id&&!liveGoals.has(goal.parent_goal_id)) throw Error('Parent goal is missing.');
    if(goal.parent_goal_id) goalEdges.set(goal.id,[goal.parent_goal_id]);
  }
  const goalVisiting=new Set<UUID>(),goalVisited=new Set<UUID>();
  function visitGoal(id:UUID) { if(goalVisiting.has(id)) throw Error('Goal hierarchy cannot contain a cycle.'); if(goalVisited.has(id)) return; goalVisiting.add(id);for(const next of goalEdges.get(id)??[])visitGoal(next);goalVisiting.delete(id);goalVisited.add(id); }
  for(const id of liveGoals.keys()) visitGoal(id);
  const checkins=live(records.goal_checkins),checkinKeys=new Set<string>();
  for(const c of checkins) { if(!liveGoals.has(c.goal_id)) throw Error('Check-in goal is missing.');const key=`${c.goal_id}/${c.local_date}`;if(checkinKeys.has(key)) throw Error('A goal can have only one check-in per date.');checkinKeys.add(key); }
  for(const project of liveProjects.values()) if(project.domain_id&&!domainIds.has(project.domain_id)) throw Error('Project domain is missing.');
  for(const paper of livePapers.values()) if(paper.project_id&&!liveProjects.has(paper.project_id)) throw Error('Paper project is missing.');
  const paperChildren=[...records.literature_items,...records.experiments,...records.research_assets,...records.conference_submissions,...records.research_feedback];
  for(const row of paperChildren) if(!allPapers.has(row.paper_id)) throw Error('Research paper reference is missing.');
  const liveExperiments=new Set(live(records.experiments).map(e=>e.id));
  for(const asset of live(records.research_assets)) if(asset.experiment_id&&!liveExperiments.has(asset.experiment_id)) throw Error('Research asset experiment is missing.');
  for(const paperId of new Set(live(records.literature_items).filter(l=>l.doi).map(l=>l.paper_id))) {const dois=live(records.literature_items).filter(l=>l.paper_id===paperId&&l.doi).map(l=>l.doi!.toLowerCase());if(new Set(dois).size!==dois.length) throw Error('DOI already exists for this paper.');}
  const liveOpportunities=new Set(live(records.opportunities).map(o=>o.id));
  for(const e of live(records.application_events)) if(!liveOpportunities.has(e.opportunity_id)) throw Error('Application opportunity is missing.');
  const liveTaskIds=new Set(live(records.tasks).map(t=>t.id));
  for(const row of [...live(records.papers),...live(records.conference_submissions),...live(records.research_feedback),...live(records.opportunities),...live(records.application_events)]) {
    const id='next_task_id' in row?row.next_task_id:'task_id' in row?row.task_id:null;
    if(id&&!liveTaskIds.has(id)) throw Error('Linked action task is missing.');
  }
  const endpointTypes:Record<string,Set<UUID>>={goals:new Set(live(records.goals).map(x=>x.id)),goal_checkins:new Set(checkins.map(x=>x.id)),projects:new Set(live(records.projects).map(x=>x.id)),papers:new Set(livePapers.keys()),
    literature_items:new Set(live(records.literature_items).map(x=>x.id)),experiments:new Set(live(records.experiments).map(x=>x.id)),research_assets:new Set(live(records.research_assets).map(x=>x.id)),conference_submissions:new Set(live(records.conference_submissions).map(x=>x.id)),
    research_feedback:new Set(live(records.research_feedback).map(x=>x.id)),opportunities:new Set(live(records.opportunities).map(x=>x.id)),application_events:new Set(live(records.application_events).map(x=>x.id)),tasks:new Set(live(records.tasks).map(x=>x.id))};
  const edgeKeys=new Set<string>();for(const edge of live(records.entity_links)) {const key=`${edge.from_type}/${edge.from_id}/${edge.to_type}/${edge.to_id}/${edge.relation}`;
    if(!endpointTypes[edge.from_type]?.has(edge.from_id)||!endpointTypes[edge.to_type]?.has(edge.to_id)||edgeKeys.has(key)) throw Error('Invalid or duplicate entity link.');edgeKeys.add(key);}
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
  const payload = { ...snapshotSchema.parse(data), schemaVersion: 4 as const, exportId, exportedAt };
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
  const v4=envelope.extend({schemaVersion:z.literal(4)});
  const result = z.union([v4,envelope.extend({schemaVersion:z.literal(3),records:phase4RecordsSchema}),envelope.extend({schemaVersion:z.literal(2),records:phase3RecordsSchema}),envelope.extend({schemaVersion:z.literal(1),records:legacy})]).safeParse(raw);
  if (!result.success) throw Error('Invalid backup format, fields or schema version. Use a LifeAxis v1, v2, v3 or v4 export.');
  const { checksum, ...payload } = result.data;
  if (checksum !== await digest(payload)) throw Error('Checksum mismatch. Choose an intact backup.');
  const data=v4.parse({...result.data,schemaVersion:4,records:{...emptyPlanning(),...payload.records}});
  validateLinks(data);
  return data;
}
