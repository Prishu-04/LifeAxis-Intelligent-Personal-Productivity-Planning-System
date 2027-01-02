import { useState } from 'react';
import { Temporal } from '@js-temporal/polyfill';
import { Button,Dialog,Field } from '../../components/ui';
import { calendarStamp,localInput,resolveTime } from '../../domain/calendar';
import { blockFields,type Task } from '../../domain/entities';
import { enums } from '../../domain/enums';
import { uuid,type UUID } from '../../domain/ids';
import { iso,minute,type Event } from '../../domain/recurrence';
import { localDate } from '../../domain/time';
import type { Mutation } from '../../domain/ports';
import type { State } from '../../lib/repository';
import { base,batch } from './planning';
import { message } from './service';
import type { Local } from './settings';

export type Draft={event?:Event;start:string;end:string;allDay:boolean;title:string;task?:Task;warning?:string};
export function fromEvent(event:Event,zone:string):Draft {
  const b=event.block;
  return {event,title:b.title,allDay:b.all_day,start:b.start_date??localInput(event.start,zone),end:b.end_date??localInput(event.end,zone)};
}
export function slot(start:string,minutes=60,task?:Task):Draft {
  return {title:task?.title??'',task,start,end:Temporal.PlainDateTime.from(start).add({minutes}).toString({smallestUnit:'minute'}),allDay:false};
}
function duration(d:Draft,zone:string){
  return d.allDay?Temporal.PlainDate.from(d.start).until(Temporal.PlainDate.from(d.end)).days*1440:(resolveTime(d.end,zone)-resolveTime(d.start,zone))/minute;
}
function finish(start:string,minutes:number,allDay:boolean,zone:string){
  return allDay?Temporal.PlainDate.from(start).add({days:minutes/1440}).toString():localInput(resolveTime(start,zone)+minutes*minute,zone);
}

export function EventEditor({local,initial,close,saved}:{local:Local;initial:Draft;close:()=>void;saved:(id:UUID)=>void}) {
  const {state,repo}=local;
  const [stamp]=useState(()=>calendarStamp(state));
  const [draft,set]=useState(initial);
  const {event}=initial,series=event?.series,old=event?.block;
  const [whole,scope]=useState(false);
  const [kind,setKind]=useState(old?.kind??'flexible');
  const [task,link]=useState<string>(old?.task_id??initial.task?.id??'');
  const [domain,choose]=useState<string>(old?.domain_id??initial.task?.domain_id??'');
  const [rule,repeat]=useState(series?.rule??'');
  const [busy,wait]=useState(false),[error,fail]=useState('');
  const zone=whole&&series?series.timezone:state.workspace.timezone;
  const [confirmed,confirmEdit]=useState(false);
  const commitment=old?.status==='planned'&&(old.kind==='fixed'||old.kind==='protected');
  const locked=old&&(old.kind==='actual'||old.status!=='planned'||(commitment&&!confirmed));
  let minutes=0;
  try {minutes=duration(draft,zone);} catch { /* Incomplete input */ }
  function changeScope(all:boolean){
    if(!series) return;
    scope(all);fail('');
    const start=series.dtstart_local,allDay=!start.includes('T');
    set(all?{...initial,start,allDay,end:finish(start,series.duration_min,allDay,series.timezone),title:series.title}:initial);
    link((all?series.task_id:old?.task_id)??'');choose((all?series.domain_id:old?.domain_id)??'');
  }
  function build(s:State,remove:boolean) {
    const row=event?.row;
    const fields={title:draft.title,kind,task_id:task?uuid.parse(task):null,domain_id:domain?uuid.parse(domain):null,course_id:old?.course_id??null};
    if(whole||(!event&&rule.trim())) {
      const data={...fields,timezone:zone,dtstart_local:draft.start,duration_min:minutes,rule:rule.trim(),until_date:series?.until_date??null};
      if(series && s.records.recurrence_exceptions.some(ex=>!ex.deleted_at&&ex.rule_id===series.id) && (data.rule!==series.rule||data.dtstart_local.slice(0,10)!==series.dtstart_local.slice(0,10))) throw Error('This series has exceptions. Keep its start date and rule or edit one occurrence.');
      const info=base(s,'recurrence_rules',series);
      return batch(s,[series?{...info,action:'update',fields:data}:{...info,action:'create',base_version:0,fields:data}]);
    }
    const info=base(s,'calendar_blocks',row);
    const ops:Mutation[]=[];
    if(series){
      const occurrence_key=localDate.parse(old?.occurrence_key);
      const ex=s.records.recurrence_exceptions.find(e=>!e.deleted_at&&e.rule_id===series.id&&e.occurrence_key===occurrence_key);
      const change=base(s,'recurrence_exceptions',ex);
      const data={rule_id:series.id,occurrence_key,action:remove?'skip' as const:'replace' as const,replacement_block_id:remove?null:info.record_id};
      ops.push(ex?{...change,action:'update',fields:data}:{...change,action:'create',base_version:0,fields:data});
    }
    if(remove){if(row) ops.push({...info,action:'delete'});}
    else {
      if(minutes<=0) throw Error('End must follow start. Check for ambiguous or nonexistent local times.');
      const block=blockFields.parse({...fields,timezone:series?.timezone??zone,all_day:draft.allDay,status:'planned',notes:old?.notes??null,energy_demand:old?.energy_demand??initial.task?.energy_demand??'normal',
        rule_id:series?.id??null,occurrence_key:old?.occurrence_key??null,start_date:draft.allDay?draft.start:null,end_date:draft.allDay?draft.end:null,
        start_at:draft.allDay?null:iso(resolveTime(draft.start,zone)),end_at:draft.allDay?null:iso(resolveTime(draft.end,zone))});
      ops.push(row?{...info,action:'update',fields:block}:{...info,action:'create',base_version:0,fields:block});
    }
    return batch(s,ops);
  }
  async function save(remove=false){
    wait(true);fail('');
    try {const result=await repo.editCalendar(stamp,s=>build(s,remove),confirmed?series?.id??event?.row?.id:undefined);saved(result.operation_id);}
    catch(e){fail(message(e));wait(false);}
  }
  return <Dialog title={series?'Edit recurring event':event?'Move or resize event':'Edit calendar event'} close={()=>!busy&&close()}>
    <form className="stack" onSubmit={e=>{e.preventDefault();if(!locked)void save();}}>
      {draft.warning&&<p role="status">{draft.warning}</p>}
      {commitment?<label><input type="checkbox" checked={confirmed} onChange={e=>confirmEdit(e.target.checked)}/> Allow a direct edit to this {kind} commitment</label>:locked&&<p role="status">Locked · {kind} event. Move and resize are unavailable.</p>}
      <fieldset className="stack min-w-0" disabled={locked||busy}>
        {series&&<Field label="Apply edit to" kind="select" value={whole?'series':'one'} onChange={e=>changeScope(e.target.value==='series')}><option value="one">This occurrence</option><option value="series">Entire series</option></Field>}
        <Field label="Event title" required maxLength={200} value={draft.title} onChange={e=>set({...draft,title:e.target.value})}/>
        <div className="pair"><Field label="Kind" kind="select" disabled={!!event||!!initial.task} value={kind} onChange={e=>setKind(enums.block_kind.parse(e.target.value))}>{enums.block_kind.options.map(k=><option key={k}>{k}</option>)}</Field>
        <Field label="Event domain" kind="select" value={domain} onChange={e=>choose(e.target.value)}><option value="">Unassigned</option>{state.records.domains.filter(d=>!d.deleted_at).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</Field></div>
        <Field label="Task link" kind="select" value={task} onChange={e=>{link(e.target.value);choose(state.records.tasks.find(t=>t.id===e.target.value)?.domain_id??'');}}><option value="">No task</option>{state.records.tasks.filter(t=>!t.deleted_at).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</Field>
        <label><input type="checkbox" disabled={!!event||!draft.start} checked={draft.allDay} onChange={e=>{
          const day=draft.start.slice(0,10),allDay=e.target.checked;
          const start=allDay?day:`${day}T${state.workspace.settings.daily_start}`;
          set({...draft,start,allDay,end:allDay?Temporal.PlainDate.from(day).add({days:1}).toString():slot(start).end});
        }}/> All day (end date exclusive)</label>
        <Field label="Start" type={draft.allDay?'date':'datetime-local'} required value={draft.start} onChange={e=>{
          const start=e.target.value;
          try {set({...draft,start,end:minutes>0?finish(start,minutes,draft.allDay,zone):draft.end});} catch {set({...draft,start});}
        }}/>
        <Field label="End (exclusive for all-day)" type={draft.allDay?'date':'datetime-local'} required value={draft.end} onChange={e=>set({...draft,end:e.target.value})}/>
        {(!event||whole)&&<Field label="Recurrence rule (RFC 5545 subset)" required={whole} placeholder="FREQ=WEEKLY;BYDAY=MO,WE;COUNT=8" value={rule} onChange={e=>repeat(e.target.value)}/>}
        <p>{zone} · {minutes>0?(draft.allDay?`${minutes/1440} days`:`${minutes} min`):'Check times'} · Local workspace</p>
        {!locked&&<div className="pair"><Button loading={busy} type="submit">Save event</Button>{event&&!whole&&<Button variant="destructive" onClick={()=>save(true)}>{series?'Skip occurrence':'Delete event'}</Button>}</div>}
      </fieldset>{error&&<p role="alert">{error}</p>}
    </form></Dialog>;
}
