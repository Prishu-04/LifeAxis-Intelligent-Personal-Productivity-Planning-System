import { Temporal } from '@js-temporal/polyfill';
import type { Snapshot } from './archive';
import type { EntityMap, Task } from './entities';
import { conflicts, events, iso, midnight, minute, overlaps, reserves, span, type Block, type Slot } from './recurrence';
import type { Instant } from './time';

export function subtract(open:Slot[], busy:Slot[]) {
  const merged:Slot[]=[];
  for(const s of [...open].sort((a,b)=>a.start-b.start)) {
    if(s.end<=s.start) continue;
    const prev=merged.at(-1);
    if(prev && prev.end>=s.start) prev.end=Math.max(prev.end,s.end);
    else merged.push({...s});
  }
  for(const b of busy) {
    for(let i=merged.length-1;i>=0;i--) {
      const s=merged[i]!;
      if(s.end<=b.start || s.start>=b.end) continue;
      const pieces=[];
      if(s.start<b.start) pieces.push({start:s.start,end:b.start});
      if(s.end>b.end) pieces.push({start:b.end,end:s.end});
      merged.splice(i,1,...pieces);
    }
  }
  return merged;
}

const length=(s:Slot)=>Math.max(0,Math.floor((s.end-s.start)/minute));
const total=(slots:Slot[])=>slots.reduce((n,s)=>n+length(s),0);
const energy={low:1,normal:2,high:3};
export function windows(data:Snapshot,date:Temporal.PlainDate) {
  const {timezone,settings}=data.workspace;
  const key=date.toString();
  const time=(t:string)=>date.toPlainDateTime(t).toZonedDateTime(timezone,{disambiguation:'reject'}).epochMilliseconds;
  const open:Slot[]=[],protectedTime:Slot[]=[];
  for(const w of data.records.availability_windows) {
    if(w.deleted_at || !w.weekdays.includes(date.dayOfWeek) || (w.start_date && w.start_date>key) || (w.end_date && w.end_date<key)) continue;
    const start=time(w.start_local),end=time(w.end_local);
    if(w.is_protected) protectedTime.push({start,end});
    else open.push({start:Math.max(start,time(settings.daily_start)),end:Math.min(end,time(settings.daily_end))});
  }
  return {open,protectedTime};
}

export function availability(data:Snapshot,first:string,days:number,now:Instant) {
  if(!Number.isInteger(days)||days<1||days>31) throw Error('Choose 1–31 days.');
  const date=Temporal.PlainDate.from(first);
  const {settings,timezone:zone}=data.workspace;
  const start=midnight(first,zone),end=date.add({days}).toZonedDateTime(zone).epochMilliseconds;
  const buffer=settings.buffer_min*minute;
  const items=events(data,start-buffer,end+buffer).filter(e=>reserves(e.block));
  const protectedTime=Array.from({length:days+2},(_,i)=>windows(data,date.add({days:i-1})).protectedTime).flat();
  const allDayBlackouts=items.filter(e=>e.block.all_day&&['fixed','protected'].includes(e.block.kind)).map(e=>e);
  const padded=(s:Slot)=>({start:s.start-buffer,end:s.end+buffer});
  const grid=Array.from({length:days},(_,i)=>{
    const day=date.add({days:i});
    const check=data.records.planner_checkins.find(c=>!c.deleted_at && c.local_date===day.toString());
    const dayStart=day.toZonedDateTime(zone).epochMilliseconds,dayEnd=day.add({days:1}).toZonedDateTime(zone).epochMilliseconds;
    const blackout=allDayBlackouts.filter(e=>e.start<dayEnd&&dayStart<e.end).map(e=>({start:Math.max(e.start,dayStart),end:Math.min(e.end,dayEnd)}));
    const open=subtract(windows(data,day).open.map(s=>({...s,start:Math.max(s.start,Math.ceil(Date.parse(now)/minute)*minute)})),blackout);
    const level=check?.energy ?? 'normal';
    const cap=check?.capacity_min ?? (level==='low'?Math.floor(total(subtract(open,[]))/2):Infinity);
    return {open,level,cap,mode:check?.mode ?? settings.mode,used:0};
  });
  function gaps(busy:Slot[]) {
    const taken=[...busy,...protectedTime].map(padded);
    return grid.map(day=>subtract(day.open,taken));
  }
  const free=gaps(items);
  const capacity=grid.reduce((sum,d,i)=>sum+Math.min(total(free[i]!),d.cap),0);
  return {start,end,items,grid,capacity,gaps,buffer,protectedTime};
}

export type Change={task:Task; previous:EntityMap['calendar_blocks'][]; next:Block[]};
export type Request={first:string;days:number;now:Instant;replan:boolean};
export function schedule(data:Snapshot,request:Request) {
  const {first,days,now,replan}=request;
  const {timezone:zone,settings}=data.workspace;
  const {start,end,items,grid,capacity,gaps,buffer,protectedTime}=availability(data,first,days,now);
  const warnings:string[]=[];
  const clashes=conflicts(items);
  for(const e of items) if(clashes.has(e.key)||protectedTime.some(p=>p.start<e.end&&p.end>e.start)) warnings.push(`Conflict · ${e.block.title} remains reserved`);
  const changes:Change[]=[];
  const unscheduled:{task:Task;reason:string;minutes:number|null}[]=[];
  const deadline=(t:Task)=>t.due_at?Date.parse(t.due_at):t.due_date?Temporal.PlainDate.from(t.due_date).add({days:1}).toZonedDateTime(zone).epochMilliseconds:Infinity;
  const ready=(t:Task)=>Math.max(Date.parse(now),t.earliest_at?Date.parse(t.earliest_at):0);
  const weight=(t:Task)=>grid[0]!.mode!=='normal' && t.domain_id ? settings.mode_weights[t.domain_id]??1 : 1;
  const tasks=data.records.tasks.filter(t=>!t.deleted_at && !['done','archived'].includes(t.status) && ready(t)<end).sort((a,b)=>
    deadline(a)-deadline(b)||a.priority.localeCompare(b.priority)||ready(a)-ready(b)||weight(b)-weight(a)||
    Math.abs(energy[a.energy_demand]-energy[grid[0]!.level])-Math.abs(energy[b.energy_demand]-energy[grid[0]!.level])||
    (a.estimated_min??0)-(b.estimated_min??0)||a.id.localeCompare(b.id));
  const added:Slot[]=[];
  for(const task of tasks) {
    const reject=(reason:string)=>unscheduled.push({task,reason,minutes:task.estimated_min});
    if(task.status==='blocked'){reject('Blocked');continue;}
    if(!task.estimated_min){reject('Missing estimate');continue;}
    const previous=data.records.calendar_blocks.filter(b=>!b.deleted_at&&b.task_id===task.id&&b.status==='planned'&&reserves(b)&&span(b,zone).end>Date.parse(now));
    if(items.some(e=>e.series&&e.block.task_id===task.id) || previous.some(b=>{
      const s=span(b,zone);
      return !replan||b.kind!=='flexible'||b.all_day||b.rule_id||s.start<=Date.parse(now)||s.start<start||s.end>end;
    })) {reject('Already scheduled or locked');continue;}
    const due=deadline(task),earliest=ready(task);
    if(due<=Math.max(start,earliest)){reject('Deadline passed or before readiness');continue;}
    // Retain every other original reservation so any selection is safe independently.
    const free=gaps([...items.filter(e=>!previous.some(p=>p.id===e.key)),...added]);
    const chunks:{slot:Slot;day:number}[]=[];
    let remaining=task.estimated_min,available=0,eligible=false;
    for(const [i,day] of grid.entries()) {
      if(day.level==='low' && task.energy_demand==='high') continue;
      eligible=true;
      let budget=day.cap-day.used;
      for(const gap of free[i]!) {
        const from=Math.ceil(Math.max(gap.start,earliest)/minute)*minute;
        const size=Math.min(budget,length({start:from,end:Math.min(due,gap.end)}));
        available+=size;
        let take=Math.min(size,remaining);
      if(take<remaining) {
          if(!task.splittable) continue;
          take=Math.min(take,remaining-settings.min_chunk_min);
          if(take<settings.min_chunk_min) continue;
        }
        if(take<=0) continue;
        chunks.push({day:i,slot:{start:from,end:from+take*minute}});
        remaining-=take; budget-=take;
        if(!remaining) break;
      }
      if(!remaining) break;
    }
    if(remaining){reject(!eligible?'Energy limit':due<=end?'Deadline too soon':available<task.estimated_min?'Insufficient capacity':'No feasible gap');continue;}
    const next=chunks.map(({slot,day}):Block=>{
      added.push(slot);grid[day]!.used+=length(slot);
      return {title:task.title,task_id:task.id,kind:'flexible',status:'planned',timezone:zone,all_day:false,start_at:iso(slot.start),end_at:iso(slot.end),
        start_date:null,end_date:null,domain_id:task.domain_id,course_id:null,rule_id:null,occurrence_key:null,notes:previous[0]?.notes??null,energy_demand:task.energy_demand};
    });
    if(next.length!==previous.length||next.some((b,i)=>b.start_at!==previous[i]?.start_at||b.end_at!==previous[i]?.end_at)) changes.push({task,previous,next});
  }
  for(const change of changes) for(const b of change.next) {
    const slot=span(b,zone);
    if(items.some(e=>e.block.kind==='fixed'&&overlaps(slot,e))) throw Error('Plan would overlap a fixed event.');
  }
  return {request,changes,unscheduled,warnings,capacity,buffer};
}
