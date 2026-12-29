import { Temporal } from '@js-temporal/polyfill';
import { type TaskFields, type Workspace } from './entities';
import { localDate, instant, type Instant, type LocalDate } from './time';
import type { Snapshot } from './archive';

export function zoned(now: Instant, zone: string) {
  return Temporal.Instant.from(now).toZonedDateTimeISO(zone);
}
export function dateAt(now: Instant, zone: string) {
  return localDate.parse(zoned(now, zone).toPlainDate().toString());
}
export function deadline(date: string, time: string, zone: string) {
  if (!time) return { due_date: date ? localDate.parse(date) : null, due_at: null };
  if (!date) throw Error('Select a date for this time.');
  try {
    const dt = Temporal.PlainDate.from(date).toPlainDateTime(time).toZonedDateTime(zone, { disambiguation: 'reject' });
    return { due_date: null, due_at: instant.parse(dt.toInstant().toString()) };
  } catch { throw Error('This local time is invalid or ambiguous. Choose a different time.'); }
}

export function blankTask(title = ''): TaskFields {
  return { title, description: null, status: 'inbox', priority: 'p2', domain_id: null, goal_id: null,
    project_id: null, parent_task_id: null, estimated_min: null, earliest_at: null, due_date: null,
    due_at: null, completed_at: null, energy_demand: 'normal', splittable: false, tags: [],
    sort_order: 0, top_date: null, top_rank: null, checklist: [] };
}

export function parseQuickAdd(text: string, today: LocalDate) {
  const draft = blankTask(text.trim());
  const ambiguous: string[] = [];
  const dates = [...text.matchAll(/\b(today|tomorrow|\d{4}-\d{2}-\d{2})\b/gi)];
  const durations = [...text.matchAll(/(?:^|\s)(?:for\s+)?(\d+)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/gi)];
  if (dates.length === 1 && dates[0]) {
    const [token] = dates[0];
    const value = /today/i.test(token) ? today : /tomorrow/i.test(token)
      ? Temporal.PlainDate.from(today).add({ days: 1 }).toString() : token;
    const parsed = localDate.safeParse(value);
    if (parsed.success) { draft.due_date = parsed.data; draft.title = draft.title.replace(token, ' '); }
    else ambiguous.push('Check the date.');
  } else if (dates.length) ambiguous.push('Select one date.');
  if (durations.length === 1 && durations[0]) {
    const [token, n, unit] = durations[0];
    const minutes = Number(n) * (unit?.toLowerCase().startsWith('h') ? 60 : 1);
    if (minutes > 0 && minutes <= 1440) {
      draft.estimated_min = minutes;
      draft.title = draft.title.replace(token, ' ');
    } else ambiguous.push('Estimate must be 1–1440 minutes.');
  } else if (durations.length) ambiguous.push('Enter a single estimate in minutes.');
  if (/\b(?:at\s+\d+|\d{1,2}[:/]\d{1,2}|\d{1,2}\s*(?:am|pm)|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i.test(text)) {
    ambiguous.push('Confirm the date and time below. Unparsed text stays in the title.');
  }
  draft.title = draft.title.replace(/\s+/g, ' ').trim();
  return { draft, ambiguous };
}

export function daySummary({ workspace, records }: Snapshot, now: Instant) {
  const current = zoned(now, workspace.timezone);
  const day = current.toPlainDate();
  const today = localDate.parse(day.toString());
  const midnight = day.toZonedDateTime(workspace.timezone).epochMilliseconds;
  const tomorrow = day.add({ days: 1 }).toZonedDateTime(workspace.timezone).epochMilliseconds;
  const local = (t: string) => day.toPlainDateTime(t).toZonedDateTime(workspace.timezone).epochMilliseconds;
  const windows = records.availability_windows.filter(w => !w.deleted_at && w.weekdays.includes(day.dayOfWeek)
    && (!w.start_date || w.start_date <= today) && (!w.end_date || w.end_date >= today));
  const buffer = workspace.settings.buffer_min * 60000;
  const planned = records.calendar_blocks.filter(b => !b.deleted_at && b.status === 'planned' && b.kind !== 'actual')
    .map(b => ({ ...b, start: b.start_at ? Date.parse(b.start_at) : Temporal.PlainDate.from(b.start_date!).toZonedDateTime(workspace.timezone).epochMilliseconds,
      end: b.end_at ? Date.parse(b.end_at) : Temporal.PlainDate.from(b.end_date!).toZonedDateTime(workspace.timezone).epochMilliseconds }))
    .filter(b => b.end + buffer > current.epochMilliseconds).sort((a,b) => a.start - b.start);
  const blocks = planned.filter(b => b.end > current.epochMilliseconds);
  const spans = [...windows.map(w => ({ start: local(w.start_local), end: local(w.end_local), busy: w.is_protected })),
    ...planned.filter(b => b.start-buffer < tomorrow && b.end+buffer > midnight).map(b => ({ start: b.start-buffer, end: b.end+buffer, busy: true }))];
  const from = Math.max(current.epochMilliseconds, local(workspace.settings.daily_start));
  const to = local(workspace.settings.daily_end);
  const points = [from, to, ...spans.flatMap(s => [s.start,s.end])].sort((a,b) => a-b);
  let ms = 0;
  points.forEach((start,i) => {
    const end = points[i+1];
    if (!end || start < from || end > to) return;
    const covering = spans.filter(s => s.start <= start && s.end >= end);
    if (covering.length && !covering.some(s => s.busy)) ms += end-start;
  });
  return { today, blocks, minutes: Math.floor(ms/60000) };
}

export function defaultSettings(): Workspace['settings'] {
  return { theme: 'dark', reduce_motion: false, daily_start: '08:00', daily_end: '18:00', buffer_min: 10,
    min_chunk_min: 15, scheduling_horizon_days: 7, mode: 'normal', mode_weights: {}, quiet_start: '22:00', quiet_end: '07:00',
    notify_enabled: false, journal_search_enabled: false, ai_enabled: false, dashboard_cards: ['tasks','schedule','deadlines'],
    sync_excluded_types: ['journal_entries','finance_accounts','finance_categories','finance_transactions','budgets','trips','workout_plans','workout_sets','workout_sessions'], first_run_done: true };
}
