import { Temporal } from '@js-temporal/polyfill';
import type { Snapshot } from './archive';
import type { UUID } from './ids';
import { dayOf, events, iso, midnight, overlaps, parseRule, reserves, span, type Block, type Event } from './recurrence';
import { windows } from './schedule';
import { localDate } from './time';

export function calendarStamp(s:Snapshot & {revisions:Readonly<Record<string,number>>}) {
  const r=s.records;
  return [s.workspace,...r.availability_windows,...r.calendar_blocks,...r.recurrence_rules,...r.recurrence_exceptions]
    .reduce((sum,row)=>sum+(s.revisions[row.id]??0),0);
}

export function localInput(ms:number,zone:string) {
  return Temporal.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(zone).toPlainDateTime().toString({smallestUnit:'minute'});
}
export function resolveTime(input:string,zone:string) {
  try {return Temporal.PlainDateTime.from(input).toZonedDateTime(zone,{disambiguation:'reject'}).epochMilliseconds;}
  catch {throw Error(`Invalid or ambiguous time in ${zone}. Choose another time.`);}
}
export function shiftBlock(block:Block,zone:string,days:number,minutes:number):Block {
  if(!Number.isInteger(days)||!Number.isInteger(minutes)||(!days&&!minutes)) throw Error('Enter a nonzero move in whole days or minutes.');
  if(block.all_day){
    if(minutes) throw Error('Move all-day events by whole days.');
    const shift=(date:string)=>localDate.parse(Temporal.PlainDate.from(date).add({days}).toString());
    return {...block,start_date:shift(block.start_date!),end_date:shift(block.end_date!)};
  }
  const slot=span(block,zone);
  const wall=Temporal.Instant.fromEpochMilliseconds(slot.start).toZonedDateTimeISO(zone).toPlainDateTime().add({days,minutes});
  const start=resolveTime(wall.toString(),zone);
  return {...block,start_at:iso(start),end_at:iso(start+slot.end-slot.start)};
}

function checkSlot(data:Snapshot,item:Event,others:Event[]) {
  const zone=data.workspace.timezone;
  if(item.block.kind!=='flexible') return;
  const occupied=others.find(e=>e.key!==item.key && reserves(e.block)&&overlaps(e,item));
  if(occupied) throw Error(`Overlaps ${occupied.block.kind} event “${occupied.block.title}” on ${localInput(occupied.start,zone)}. Choose another slot.`);
  for(let day=dayOf(item.start,zone);day.toZonedDateTime(zone).epochMilliseconds<item.end;day=day.add({days:1})) {
    if(windows(data,day).protectedTime.some(w=>overlaps(w,item))) throw Error(`Overlaps protected time on ${day.toString()}. Choose another slot.`);
  }
}

export function checkCalendar(before:Snapshot,after:Snapshot,changed:Set<UUID>,confirmed?:UUID) {
  for(const old of [...before.records.calendar_blocks,...before.records.recurrence_rules]) {
    if(!changed.has(old.id))continue;
    const direct=confirmed===(('rule_id' in old && old.rule_id)||old.id);
    if(old.kind==='actual'||('status' in old && old.status!=='planned')||(!direct&&old.kind!=='flexible')) throw Error('Locked events cannot be moved or resized.');
    const updated=('rule' in old?after.records.recurrence_rules:after.records.calendar_blocks).find(r=>r.id===old.id);
    if(updated?.kind!==old.kind)throw Error('Cannot change the event lock.');
  }
  for(const ex of after.records.recurrence_exceptions.filter(e=>changed.has(e.id))) {
    const kind=after.records.recurrence_rules.find(r=>r.id===ex.rule_id)?.kind;
    if(kind==='actual'||(kind!=='flexible'&&confirmed!==ex.rule_id)) throw Error('Locked series cannot be edited.');
  }
  checkReservations(after,changed);
}
export function checkReservations(after:Snapshot,changed:Set<UUID>){
  const zone=after.workspace.timezone;
  for(const row of after.records.calendar_blocks) {
    if(!changed.has(row.id)||row.deleted_at) continue;
    const slot=span(row,zone);
    const items=events(after,slot.start,slot.end);
    checkSlot(after,{...slot,key:row.id,block:row},items);
  }
  for(const rule of after.records.recurrence_rules) {
    if(rule.deleted_at||!changed.has(rule.id)||rule.kind!=='flexible') continue;
    const parsed=parseRule(rule.rule),until=rule.until_date??parsed.until;
    const tz=rule.dtstart_local.includes('T')?rule.timezone:zone;
    const first=Temporal.PlainDate.from(rule.dtstart_local);
    let count=0;
    const unmodified={workspace:after.workspace,records:{...after.records,recurrence_rules:[rule],calendar_blocks:[],recurrence_exceptions:[]}};
    for(let year=0;year<11;year++) {
      const start=midnight(first.add({years:year}).toString(),tz);
      const end=midnight(first.add({years:year+1}).toString(),tz);
      const items=events(after,start,end);
      count+=events(unmodified,start,end).filter(e=>e.start>=start).length;
      for(const item of items) if(item.series?.id===rule.id && !item.row && item.start>=start){
        checkSlot(after,item,items);
        if(item.end>end) checkSlot(after,item,events(after,item.start,item.end));
      }
      if((until && midnight(until,tz)<end)||(parsed.count && count>=parsed.count)) break;
      if(year===10) throw Error('Shorten the series to verify all conflicts within 11 years.');
    }
    if(!count) throw Error('The rule has no matching dates.');
  }
}
