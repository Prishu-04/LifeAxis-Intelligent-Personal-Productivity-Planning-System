import { z } from 'zod';
import { commonColumns, title } from './schemas/common';
import { uuid } from './ids';
import { instant, localDate } from './time';
import { enums } from './enums';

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

// Register complete row shapes only as their feature contracts are introduced.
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
  calendar_blocks: commonColumns.extend({
    title, kind: enums.block_kind, status: enums.block_status, start_at: instant.nullable(), end_at: instant.nullable(),
    all_day: z.boolean(), start_date: localDate.nullable(), end_date: localDate.nullable(), timezone: zone,
    domain_id: uuid.nullable(), task_id: uuid.nullable(), course_id: z.null(), rule_id: z.null(), occurrence_key: z.null(),
    energy_demand: enums.energy, notes: z.string().max(20000).nullable(),
  }).refine(b => b.all_day ? !b.start_at && !b.end_at && b.start_date && b.end_date && b.start_date < b.end_date
    : !b.start_date && !b.end_date && b.start_at && b.end_at && Date.parse(b.start_at) < Date.parse(b.end_at), 'Invalid calendar interval.'),
  import_runs: commonColumns.extend({
    source_kind: z.literal('workspace_json'), source_checksum: z.string().regex(/^[a-f0-9]{64}$/),
    started_at: instant, completed_at: instant.nullable(), summary: z.strictObject({ export_id: uuid, tasks: z.int().nonnegative() }),
    status: z.enum(['previewed','committed','failed','rolled_back']),
  }),
  import_keys: commonColumns.extend({
    source_kind: z.literal('workspace_json'), external_key: uuid, entity_type: z.literal('tasks'), entity_id: uuid, import_run_id: uuid,
  }),
};

export type EntityMap = { [K in keyof typeof entitySchemas]: z.infer<(typeof entitySchemas)[K]> };
export type RecordType = keyof EntityMap;
export type WritableFields<T extends RecordType> = Omit<EntityMap[T], keyof z.infer<typeof commonColumns>>;
export type Task = EntityMap['tasks'];
export type TaskFields = WritableFields<'tasks'>;
