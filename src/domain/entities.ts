import { z } from 'zod';
import { commonColumns, title } from './schemas/common';
import { uuid } from './ids';
import { instant, localDate } from './time';
import { enums } from './enums';
import { parseRule } from './recurrence';
import { Temporal } from '@js-temporal/polyfill';

const unique = (items: unknown[]) => new Set(items).size === items.length;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const zone = z.string().max(100).refine(value => {
  try { new Intl.DateTimeFormat('en', { timeZone: value }); return !/^[+-]/.test(value); }
  catch { return false; }
}, 'Choose a valid IANA time zone.');
export const settingsSchema = z.strictObject({
  theme: z.enum(['light', 'dark', 'system']), reduce_motion: z.boolean(),
  daily_start: time, daily_end: time, buffer_min: z.int().min(0).max(120),
  min_chunk_min: z.int().min(5).max(120), scheduling_horizon_days: z.int().min(1).max(31),
  study_daily_budget_min:z.int().min(0).max(1440).default(180),
  mode: enums.planner_mode, mode_weights: z.record(uuid, z.number().positive()),
  quiet_start: time, quiet_end: time, notify_enabled: z.literal(false), journal_search_enabled: z.literal(false),
  ai_enabled: z.literal(false), dashboard_cards: z.array(z.enum(['tasks','schedule','deadlines'])).max(3),
  sync_excluded_types: z.array(z.enum(['journal_entries','finance_accounts','finance_categories','finance_transactions','budgets','trips','workout_plans','workout_sets','workout_sessions'])).max(9),
  first_run_done: z.literal(true),
}).refine(s => s.daily_start < s.daily_end, 'Day end must follow day start.');

export const workspaceSchema = commonColumns.omit({ workspace_id: true }).extend({
  owner_id: z.null(), deleted_at: z.null(), name: title, timezone: zone,
  locale: z.string().max(40).refine(value => {
    try { return Intl.DateTimeFormat.supportedLocalesOf([value]).length === 1; } catch { return false; }
  }, 'Enter a supported locale such as en-IN.'),
  currency: z.literal('INR'), week_start: z.int().min(1).max(7),
  enabled_modules: z.array(z.enum(['tasks','calendar'])).max(2).refine(unique), settings: settingsSchema,
});
export type Workspace = z.infer<typeof workspaceSchema>;

export const taskFields = z.strictObject({
  title, description: z.string().max(20000).nullable(), domain_id: uuid.nullable(), parent_task_id: uuid.nullable(),
  goal_id: z.null(), project_id: z.null(), status: enums.task_status, priority: enums.task_priority,
  estimated_min: z.int().min(1).max(1440).nullable(), earliest_at: instant.nullable(),
  due_at: instant.nullable(), due_date: localDate.nullable(), completed_at: instant.nullable(),
  energy_demand: enums.energy, splittable: z.boolean(), sort_order: z.int(),
  tags: z.array(z.string().trim().min(1).max(80).toLowerCase()).max(30).refine(unique, 'Remove duplicate tags.'),
  top_rank: z.int().min(1).max(3).nullable(), top_date: localDate.nullable(),
  checklist: z.array(z.strictObject({ id: uuid, title, done: z.boolean() })).max(100)
    .refine(items => unique(items.map(item => item.id)), 'Duplicate checklist ID.'),
}).refine(t => !(t.due_at && t.due_date), 'Use either a due date or a timed deadline.')
  .refine(t => !!t.top_rank === !!t.top_date, 'A top priority needs a date and a rank.')
  .refine(t => (t.status === 'done') === !!t.completed_at, 'Check the completion date.');

export const blockFields = z.strictObject({
  title, kind: enums.block_kind, status: enums.block_status, start_at: instant.nullable(), end_at: instant.nullable(),
  all_day: z.boolean(), start_date: localDate.nullable(), end_date: localDate.nullable(), timezone: zone,
  domain_id: uuid.nullable(), task_id: uuid.nullable(), course_id: uuid.nullable(), rule_id: uuid.nullable(), occurrence_key: localDate.nullable(),
  energy_demand: enums.energy, notes: z.string().max(20000).nullable(),
}).refine(b => !!b.rule_id===!!b.occurrence_key && (b.all_day ? !b.start_at && !b.end_at && b.start_date && b.end_date && b.start_date < b.end_date
  : !b.start_date && !b.end_date && b.start_at && b.end_at && Date.parse(b.start_at) < Date.parse(b.end_at)), 'Invalid calendar interval.');
export const ruleFields = z.strictObject({
  title, timezone:zone, dtstart_local:z.string().regex(/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d)?$/), duration_min:z.int().positive().max(31*1440),
  rule:z.string().max(256),kind:enums.block_kind,domain_id:uuid.nullable(),course_id:uuid.nullable(),task_id:uuid.nullable(),until_date:localDate.nullable(),
}).refine(r => {
  try {
    const {count,until}=parseRule(r.rule);
    const date=localDate.parse(r.dtstart_local.slice(0,10));
    if(r.dtstart_local.includes('T')) Temporal.PlainDateTime.from(r.dtstart_local).toZonedDateTime(r.timezone,{disambiguation:'reject'});
    else if(r.duration_min%1440) return false;
    return !!(count||until||r.until_date) && !(r.until_date && (count || until)) && (r.until_date ?? until ?? date)>=date;
  } catch { return false; }
},'Check the series start, duration, filters and end condition.');
const focusFields=z.strictObject({
  task_id:uuid.nullable(),topic_id:uuid.nullable(),domain_id:uuid.nullable(),target_min:z.int().positive().max(1440),status:enums.focus_status,
  started_at:instant,ended_at:instant.nullable(),intervals:z.array(z.strictObject({start_at:instant,end_at:instant.nullable()})).min(1),
}).refine(s => {
  if(s.started_at!==s.intervals[0]?.start_at || !!s.ended_at!==(s.status==='completed'||s.status==='abandoned')) return false;
  let cursor=Date.parse(s.started_at);
  for(const [i,p] of s.intervals.entries()) {
    if(Date.parse(p.start_at)<cursor || !p.end_at!==(i===s.intervals.length-1 && s.status==='running')) return false;
    cursor=Date.parse(p.end_at ?? p.start_at);
    if(cursor<Date.parse(p.start_at)) return false;
  }
  return !s.ended_at || Date.parse(s.ended_at)>=cursor;
},'Invalid focus interval or clock change.');

export const entitySchemas = {
  domains: commonColumns.extend({
    name: title,
    slug: z.string().trim().min(1),
    color: z.string().trim().min(1),
    sort_order: z.int(),
    active: z.boolean(),
  }),
  tasks: taskFields.safeExtend(commonColumns.shape),
  availability_windows: commonColumns.extend({
    weekdays: z.array(z.int().min(1).max(7)).min(1).max(7).refine(unique), start_local: time, end_local: time,
    start_date: localDate.nullable(), end_date: localDate.nullable(), is_protected: z.boolean(), label: title,
  }).refine(w => w.start_local < w.end_local && (!w.start_date || !w.end_date || w.start_date <= w.end_date), 'Check the window range. Split overnight windows at midnight.'),
  calendar_blocks:commonColumns.extend(blockFields.shape).refine(b=>blockFields.strip().safeParse(b).success,'Invalid calendar interval.'),
  recurrence_rules:ruleFields.safeExtend(commonColumns.shape),
  recurrence_exceptions:commonColumns.extend({rule_id:uuid,occurrence_key:localDate,action:z.enum(['skip','replace']),replacement_block_id:uuid.nullable()})
    .refine(e => (e.action==='replace')===!!e.replacement_block_id),
  planner_checkins:commonColumns.extend({local_date:localDate,energy:enums.energy,mode:enums.planner_mode,capacity_min:z.int().nonnegative().nullable(),note:z.string().max(2000).nullable()}),
  focus_sessions:focusFields.safeExtend(commonColumns.shape),
  plan_changes:commonColumns.extend({proposal_id:uuid,applied_at:instant,undone_at:instant.nullable(),entries:z.array(z.strictObject({
    block_id:uuid,previous:blockFields.nullable(),next:blockFields.nullable(),result_version:z.int().positive(),
  })).min(1).max(500)}),
  roadmaps:commonColumns.extend({domain_id:uuid.nullable(),title,description:z.string().nullable(),start_date:localDate.nullable(),end_date:localDate.nullable(),source_key:z.string().nullable()})
    .refine(r=>!r.start_date||!r.end_date||r.start_date<=r.end_date),
  study_modules:commonColumns.extend({roadmap_id:uuid,title,description:z.string().nullable(),sort_order:z.int(),start_date:localDate.nullable(),end_date:localDate.nullable(),source_key:z.string().nullable()}),
  study_topics:commonColumns.extend({module_id:uuid,title,description:z.string().nullable(),sort_order:z.int(),source_key:z.string().nullable(),status:enums.topic_status,difficulty:z.int().min(1).max(5).nullable(),
    estimated_min:z.int().positive().nullable(),target_start:localDate.nullable(),target_end:localDate.nullable(),next_review:localDate.nullable(),
    resources:z.array(z.strictObject({title,url:z.url({protocol:/^https?$/})})),evidence:z.string().nullable(),mastered_at:instant.nullable()})
    .refine(t => (t.status!=='mastered'||!!t.evidence?.trim()) && (!t.target_start||!t.target_end||t.target_start<=t.target_end)),
  topic_prerequisites:commonColumns.extend({topic_id:uuid,prerequisite_topic_id:uuid}),
  study_attempts:commonColumns.extend({topic_id:uuid,kind:enums.attempt_kind,source:z.string().trim().min(1).max(200),occurred_at:instant,
    duration_min:z.int().positive().max(1440),result:enums.attempt_result,independent:z.boolean(),questions_attempted:z.int().nonnegative().nullable(),
    correct:z.int().nonnegative().nullable(),marks:z.number().finite().nullable(),maximum_marks:z.number().positive().nullable(),
    complexity:z.string().max(80).nullable(),notes:z.string().max(4000).nullable()})
    .refine(a=>(a.questions_attempted===null)===(a.correct===null) && (a.correct===null||a.questions_attempted!==null&&a.correct<=a.questions_attempted)
      && (a.maximum_marks===null ? a.marks===null : a.marks!==null&&a.marks<=a.maximum_marks)
      && (a.kind!=='dsa'||a.complexity!==null)),
  mock_tests:commonColumns.extend({kind:z.enum(['gate_da','gate_cs','aptitude']),title,occurred_at:instant,duration_min:z.int().positive().max(1440),
    marks:z.number().finite(),maximum_marks:z.number().positive(),questions_attempted:z.int().nonnegative().nullable(),correct:z.int().nonnegative().nullable(),
    topic_gaps:z.array(uuid).max(500),negative_marking:z.boolean(),source:z.string().trim().min(1).max(200),notes:z.string().max(4000).nullable()})
    .refine(m=>(m.questions_attempted===null)===(m.correct===null)&&(m.correct===null||m.questions_attempted===null||m.correct<=m.questions_attempted)&&m.marks<=m.maximum_marks),
  semesters:commonColumns.extend({title,academic_year:z.string().trim().min(1).max(30),term:z.string().trim().min(1).max(40),start_date:localDate,end_date:localDate})
    .refine(s=>s.start_date<=s.end_date),
  courses:commonColumns.extend({semester_id:uuid,title,code:z.string().trim().min(1).max(40),instructor:z.string().nullable(),room:z.string().nullable(),credits:z.number().nonnegative().nullable()}),
  attendance:commonColumns.extend({course_id:uuid,occurred_on:localDate,status:enums.attendance_status,scheduled_min:z.int().positive().max(1440),notes:z.string().max(1000).nullable()}),
  assessments:commonColumns.extend({course_id:uuid,title,kind:z.enum(['assignment','quiz','exam','lab','other']),due_at:instant.nullable(),due_date:localDate.nullable(),
    task_id:uuid.nullable(),status:z.enum(['planned','submitted','graded','cancelled']),marks:z.number().finite().nullable(),maximum_marks:z.number().positive().nullable(),notes:z.string().max(4000).nullable()})
    .refine(a=>!(a.due_at&&a.due_date)&&(a.marks===null)===(a.maximum_marks===null)&&(a.maximum_marks===null||a.marks!<=a.maximum_marks)),
  import_runs: commonColumns.extend({
    source_kind: z.enum(['workspace_json','study_source']), source_checksum: z.string().regex(/^[a-f0-9]{64}$/),
    started_at: instant, completed_at: instant.nullable(), summary: z.record(z.string(),z.union([uuid,z.int().nonnegative(),z.string().max(200)])),
    status: z.enum(['previewed','committed','failed','rolled_back']),
  }),
  import_keys: commonColumns.extend({
    source_kind: z.enum(['workspace_json','study_source']), external_key: z.string().min(1).max(300),
    entity_type:z.enum(['tasks','roadmaps','study_modules','study_topics','semesters','courses','assessments']),entity_id:uuid,import_run_id:uuid,
  }),
};

export type EntityMap = { [K in keyof typeof entitySchemas]: z.infer<(typeof entitySchemas)[K]> };
export type RecordType = keyof EntityMap;
export type WritableFields<T extends RecordType> = Omit<EntityMap[T], keyof z.infer<typeof commonColumns>>;
export type Task = EntityMap['tasks'];
export type TaskFields = WritableFields<'tasks'>;
