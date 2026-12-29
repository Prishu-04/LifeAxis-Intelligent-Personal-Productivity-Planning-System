import { Temporal } from '@js-temporal/polyfill';
import type { EntityMap, WritableFields } from './entities';
import type { Snapshot } from './archive';
import { instant, localDate } from './time';

export const minute = 60000;
export const iso = (ms: number) => instant.parse(new Date(ms).toISOString());
export const dayOf = (ms: number, zone: string) => Temporal.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(zone).toPlainDate();
export const midnight = (date: string, zone: string) => Temporal.PlainDate.from(date).toZonedDateTime(zone).epochMilliseconds;
export type Block = WritableFields<'calendar_blocks'>;
export type Slot = { start: number; end: number };
export type Event = Slot & { key: string; block: Block; row?: EntityMap['calendar_blocks']; series?: EntityMap['recurrence_rules'] };
export const overlaps = (a: Slot,b: Slot) => a.start < b.end && b.start < a.end;
export const reserves = (b: Block) => b.kind !== 'actual' && b.status !== 'cancelled';
export const weekdays = ['MO','TU','WE','TH','FR','SA','SU'];

export function parseRule(text: string) {
  const parts = new Map<string,string>();
  for (const pair of text.split(';')) {
    const [field,value,...extra] = pair.split('=');
    if (!field || !value || extra.length || parts.has(field) || !['FREQ','INTERVAL','COUNT','UNTIL','BYDAY','BYMONTHDAY'].includes(field)) throw Error('Unsupported recurrence rule.');
    parts.set(field,value);
  }
  const freq = parts.get('FREQ');
  if (freq !== 'DAILY' && freq !== 'WEEKLY' && freq !== 'MONTHLY') throw Error('Choose daily, weekly or monthly.');
  const positive = (s: string) => {
    if (!/^[1-9]\d{0,3}$/.test(s) || Number(s)>3660) throw Error('Use a count or interval from 1 to 3660.');
    return Number(s);
  };
  const interval = positive(parts.get('INTERVAL') ?? '1');
  const count = parts.has('COUNT') ? positive(parts.get('COUNT')!) : null;
  const until = parts.has('UNTIL') ? localDate.parse(parts.get('UNTIL')!.replace(/^(\d{4})(\d\d)(\d\d)$/,'$1-$2-$3')) : null;
  const days = parts.get('BYDAY')?.split(',').map(s => weekdays.indexOf(s)+1) ?? [];
  const dates = parts.get('BYMONTHDAY')?.split(',').map(n => /^-?\d{1,2}$/.test(n) ? Number(n) : 0) ?? [];
  if (days.includes(0) || dates.some(n => !n || Math.abs(n)>31) || (dates.length && freq==='WEEKLY') || (count && until)) throw Error('Invalid recurrence filters or end condition.');
  return {freq,interval,count,until,days,dates};
}

export function span(block: Block, zone: string): Slot {
  return block.all_day ? {start:midnight(block.start_date!,zone),end:midnight(block.end_date!,zone)}
    : {start:Date.parse(block.start_at!),end:Date.parse(block.end_at!)};
}

function matches(date: Temporal.PlainDate, first: Temporal.PlainDate, rule: ReturnType<typeof parseRule>) {
  const diff = first.until(date).days;
  const periods = rule.freq==='DAILY' ? diff : rule.freq==='WEEKLY' ? Math.floor((diff+first.dayOfWeek-1)/7) : (date.year-first.year)*12+date.month-first.month;
  if (periods % rule.interval) return false;
  if (rule.days.length && !rule.days.includes(date.dayOfWeek)) return false;
  if (rule.dates.length && !rule.dates.some(n => n===date.day || n===date.day-date.daysInMonth-1)) return false;
  if (rule.freq==='WEEKLY' && !rule.days.length) return date.dayOfWeek===first.dayOfWeek;
  if (rule.freq==='MONTHLY' && !rule.days.length && !rule.dates.length) return date.day===first.day;
  return true;
}

// Local date keys survive a series time edit. Missing wall times are skipped, folds use the earlier offset.
export function events(data: Snapshot, start: number, end: number): Event[] {
  if (!Number.isFinite(start+end) || end<=start || end-start>400*1440*minute) throw Error('Use a calendar range of up to 400 days.');
  const zone = data.workspace.timezone;
  const items: Event[] = [];
  const exceptions = new Map(data.records.recurrence_exceptions.filter(r=>!r.deleted_at).map(r=>[`${r.rule_id}/${r.occurrence_key}`,r]));
  for (const row of data.records.calendar_blocks) {
    if (row.deleted_at || row.status==='cancelled') continue;
    const slot = span(row,zone);
    if (overlaps(slot,{start,end})) items.push({...slot,key:row.id,block:row,row});
  }
  let budget = 250000;
  for (const series of data.records.recurrence_rules) {
    if (series.deleted_at) continue;
    const rule = parseRule(series.rule);
    const first = Temporal.PlainDate.from(series.dtstart_local);
    const clock = series.dtstart_local.split('T')[1];
    const tz = clock ? series.timezone : zone;
    const until = series.until_date ?? rule.until;
    const last = dayOf(end-1,tz);
    const lower = dayOf(start,tz).subtract({days:Math.ceil(series.duration_min/1440)+1});
    let date = rule.count || Temporal.PlainDate.compare(first,lower)>0 ? first : lower;
    let count = 0;
    for (; Temporal.PlainDate.compare(date,last)<=0; date=date.add({days:1})) {
      if (--budget<0) throw Error('Too many occurrences. Narrow the date range or shorten the series.');
      const key = localDate.parse(date.toString());
      if ((until && key>until) || (rule.count && count>=rule.count)) break;
      if (!matches(date,first,rule)) continue;
      const wall = date.toPlainDateTime(clock ?? '00:00');
      const actual = wall.toZonedDateTime(tz);
      if (clock && !actual.toPlainDateTime().equals(wall)) continue;
      count++;
      const id = `${series.id}/${key}`;
      const exception=exceptions.get(id);
      if(exception?.action==='skip') continue;
      if(exception?.action==='replace') {
        const row=data.records.calendar_blocks.find(b=>b.id===exception.replacement_block_id&&!b.deleted_at);
        if(row) {const slot=span(row,zone);if(overlaps(slot,{start,end})) items.push({...slot,key:row.id,block:row,row});}
        continue;
      }
      const from = actual.epochMilliseconds;
      let to:number;
      if(clock) {
        const target=actual.add({minutes:series.duration_min});
        if(target.toPlainDateTime().since(actual.toPlainDateTime()).total({unit:'minutes'})!==series.duration_min) continue;
        to=target.epochMilliseconds;
      } else {
        if(series.duration_min%1440) throw Error('All-day recurrence duration must be whole days.');
        to=date.add({days:series.duration_min/1440}).toZonedDateTime(tz).epochMilliseconds;
      }
      if (from>=end || to<=start) continue;
      items.push({key:id,series,start:from,end:to,block:{ title:series.title,kind:series.kind,status:'planned',timezone:series.timezone,
        rule_id:series.id,occurrence_key:key,all_day:!clock,start_at:clock?iso(from):null,end_at:clock?iso(to):null,
        start_date:clock?null:key,end_date:clock?null:localDate.parse(dayOf(to,tz).toString()),task_id:series.task_id,
        domain_id:series.domain_id,course_id:null,notes:null,energy_demand:'normal' }});
    }
  }
  return items.sort((a,b) => a.start-b.start || a.key.localeCompare(b.key));
}

export function conflicts(items: Event[]) {
  const keys = new Set<string>();
  let longest: Event | undefined;
  for (const item of [...items].sort((a,b) => a.start-b.start)) {
    if (!reserves(item.block)) continue;
    if (longest && overlaps(longest,item)) { keys.add(item.key); keys.add(longest.key); }
    if (!longest || item.end>longest.end) longest=item;
  }
  return keys;
}
