'use client';
import { useContext,useMemo,useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import multiMonthPlugin from '@fullcalendar/multimonth';
import interactionPlugin from '@fullcalendar/interaction';
import luxonPlugin from '@fullcalendar/luxon3';
import type { EventClickArg,EventDropArg,DateSelectArg,EventInput } from '@fullcalendar/core';
import type { EventResizeDoneArg } from '@fullcalendar/interaction';
import { Temporal } from '@js-temporal/polyfill';
import { AlertTriangle,Plus } from 'lucide-react';
import { WorkspaceContext } from '../../components/shell';
import { Button,Card,Dialog,Field,PageHeader } from '../../components/ui';
import type { WritableFields } from '../../domain/entities';
import {instant,localDate} from '../../domain/time';
import type { UUID } from '../../domain/ids';
import { events,conflicts,span } from '../../domain/recurrence';
import type { Block } from '../../domain/recurrence';
import { dateAt } from '../../domain/planner';
import type { EntityMap } from '../../domain/entities';
import { base,batch } from './planning';
import { message,newId } from './service';
import { Daily } from './daily';
import { SourceImporter } from './study';

type Draft={block?:EntityMap['calendar_blocks'];series?:EntityMap['recurrence_rules'];occurrence?:string;allDay:boolean;start:string;end:string;title:string;kind:Block['kind'];task:string;rule:string;mode:'one'|'series'};
function localInput(ms:number,zone:string) {
  return Temporal.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(zone).toPlainDateTime().toString({smallestUnit:'minute'});
}
function initial(zone:string,at:number,allDay=false):Draft {
  const start=allDay?dateAt(new Date(at).toISOString() as never,zone):localInput(at,zone);
  return {allDay,start,end:allDay?Temporal.PlainDate.from(start).add({days:1}).toString():localInput(at+3600000,zone),title:'',kind:'flexible',task:'',rule:'',mode:'one'};
}
function display(e:ReturnType<typeof events>[number]):EventInput {
  const b=e.block;
  return {id:e.key,title:b.title,start:b.all_day?b.start_date!:b.start_at!,end:b.all_day?b.end_date!:b.end_at!,allDay:b.all_day,
    editable:b.kind==='flexible'&&b.status==='planned',backgroundColor:b.kind==='fixed'?'#818cf8':b.kind==='protected'?'#fb7185':b.kind==='actual'?'#34d399':'#2dd4bf',
    borderColor:b.kind==='fixed'?'#818cf8':b.kind==='protected'?'#fb7185':b.kind==='actual'?'#34d399':'#2dd4bf',extendedProps:{event:e}};
}

export function Calendar({date}:{date?:string}) {
  const {local,current}=useContext(WorkspaceContext)!;
  const {state,repo}=local;const {timezone:zone}=state.workspace;
  const [draft,setDraft]=useState<Draft|null>(null),[error,fail]=useState(''),[busy,wait]=useState(false),[notice,notify]=useState('');
  const [window,setWindow]=useState({start:Date.parse(current),end:Date.parse(current)+31*86400000});
  const occurrences=useMemo(()=>events(state,window.start-86400000,window.end+86400000),[state,window]);
  const blocked=conflicts(occurrences);
  const input=occurrences.map(e=>display(e));
  function open(e?:ReturnType<typeof events>[number],date?:string,allDay=false) {
    const baseDraft=initial(zone,Date.parse(current),allDay);
    if(date) {baseDraft.start=date;baseDraft.end=Temporal.PlainDate.from(date).add({days:1}).toString();}
    if(e) {
      baseDraft.block=e.row;baseDraft.series=e.series;baseDraft.occurrence=e.series?e.key.slice(e.key.lastIndexOf('/')+1):undefined;
      baseDraft.mode=e.series?'one':'one';baseDraft.title=e.block.title;baseDraft.kind=e.block.kind;baseDraft.allDay=e.block.all_day;
      baseDraft.start=e.block.all_day?e.block.start_date!:localInput(e.start,zone);
      baseDraft.end=e.block.all_day?e.block.end_date!:localInput(e.end,zone);baseDraft.task=e.block.task_id??'';
      baseDraft.rule=e.series?.rule??'';
    }
    setDraft(baseDraft);fail('');
  }
  async function save(value:Draft) {
    wait(true);fail('');
    try {
      await repo.transact((s)=>{
        const atInstant=(value:string)=>{
          const dt=Temporal.PlainDateTime.from(value);
          return dt.toZonedDateTime(zone,{disambiguation:'reject'}).toInstant().toString();
        };
        let block:WritableFields<'calendar_blocks'>;
        if(value.allDay) {
          const start=Temporal.PlainDate.from(value.start),end=Temporal.PlainDate.from(value.end);
          if(Temporal.PlainDate.compare(start,end)>=0) throw Error('End date must follow start date.');
          block={title:value.title,kind:value.kind,status:'planned',all_day:true,start_date:localDate.parse(start.toString()),end_date:localDate.parse(end.toString()),start_at:null,end_at:null,
            timezone:zone,domain_id:null,task_id:value.task?value.task as UUID:null,course_id:null,rule_id:null,occurrence_key:null,energy_demand:'normal',notes:null};
        } else {
          const start=atInstant(value.start),end=atInstant(value.end);
          if(Date.parse(start)>=Date.parse(end)) throw Error('End time must follow start time.');
          block={title:value.title,kind:value.kind,status:'planned',start_date:null,end_date:null,start_at:instant.parse(start),end_at:instant.parse(end),all_day:false,
            timezone:zone,domain_id:null,task_id:value.task?value.task as UUID:null,course_id:null,rule_id:null,occurrence_key:null,energy_demand:'normal',notes:null};
        }
        const series=value.rule.trim()?{title:value.title,timezone:zone,dtstart_local:value.start,duration_min:value.allDay?Temporal.PlainDate.from(value.start).until(Temporal.PlainDate.from(value.end)).days*1440:Math.round((Date.parse(atInstant(value.end))-Date.parse(atInstant(value.start)))/60000),
          rule:value.rule,kind:value.kind,domain_id:null,course_id:null,task_id:block.task_id,until_date:null}:null;
        if(value.series && value.mode==='series') {
          const sr=s.records.recurrence_rules.find(r=>r.id===value.series!.id);
          if(!sr||s.revisions[sr.id]!==state.revisions[sr.id]) throw Error('Series changed. Reopen the event.');
          if(series) return batch(s,[{...base(s,'recurrence_rules',sr),action:'update',fields:series}]);
          const all=s.records.calendar_blocks.filter(b=>b.rule_id===sr.id&&!b.deleted_at);
          if(all.length) throw Error('Delete occurrence edits before removing this series.');
          return batch(s,[{...base(s,'recurrence_rules',sr),action:'delete'}]);
        }
        if(value.series && value.occurrence) {
          const exception=s.records.recurrence_exceptions.find(e=>e.rule_id===value.series!.id&&e.occurrence_key===value.occurrence&&!e.deleted_at);
          const existing=s.records.calendar_blocks.find(b=>b.rule_id===value.series!.id&&b.occurrence_key===value.occurrence&&!b.deleted_at);
          const ops2:import('../../domain/ports').Mutation[]=[];
          if(exception) ops2.push({...base(s,'recurrence_exceptions',exception),action:'update' as const,fields:{action:'replace' as const,replacement_block_id:existing?.id??newId()}});
            else ops2.push({...base(s,'recurrence_exceptions'),action:'create' as const,base_version:0 as const,fields:{rule_id:value.series.id,occurrence_key:localDate.parse(value.occurrence),action:'replace' as const,replacement_block_id:newId()}});
          const newBlock={...block,rule_id:value.series.id,occurrence_key:value.occurrence as never,timezone:value.series.timezone};
          if(existing) {ops2[0]!.fields={action:'replace',replacement_block_id:existing.id};ops2.push({...base(s,'calendar_blocks',existing),action:'update',fields:newBlock});}
          else {const exceptionId=(ops2[0] as {fields:{replacement_block_id:UUID}}).fields.replacement_block_id;
            ops2[0]!.fields={action:'replace',replacement_block_id:exceptionId};ops2.push({...base(s,'calendar_blocks'),record_id:exceptionId,action:'create',base_version:0,fields:newBlock});}
          return batch(s,ops2);
        }
        if(series) {
          const id=newId();
          return batch(s,[{...base(s,'recurrence_rules'),record_id:id,action:'create',base_version:0,fields:series}]);
        }
        if(!value.block&&block.task_id&&block.start_at&&block.end_at){
          const start=Date.parse(block.start_at),end=Date.parse(block.end_at);
          if(events(s,start,end).some(e=>e.block.kind==='fixed'||e.block.kind==='protected'))throw Error('This overlaps a fixed or protected event. Choose another time.');
        }
        const old=value.block?s.records.calendar_blocks.find(b=>b.id===value.block!.id):undefined;
        const b=base(s,'calendar_blocks',old);
        return batch(s,[old?{...b,action:'update',fields:block}:{...b,action:'create',base_version:0,fields:block}]);
      });
      setDraft(null);notify('Calendar saved.');
    } catch(e){fail(message(e));}finally{wait(false);}
  }
  async function move(arg:EventDropArg|EventResizeDoneArg) {
    const ev=arg.event.extendedProps.event as ReturnType<typeof events>[number];
    if(!ev.row||ev.series||ev.block.kind!=='flexible'){arg.revert();notify('Recurring, fixed and protected events require the event form.');return;}
    if(!arg.event.start||!arg.event.end){arg.revert();return;}
    if(ev.block.all_day) {
      const start=localDate.parse(arg.event.startStr.slice(0,10)),end=localDate.parse(arg.event.endStr.slice(0,10));
      try {await repo.transact(s=>{
        const live=s.records.calendar_blocks.find(b=>b.id===ev.row?.id);
        if(!live||s.revisions[live.id]!==state.revisions[live.id]) throw Error('Event changed.');
        return batch(s,[{...base(s,'calendar_blocks',live),action:'update',fields:{start_date:start,end_date:end}}]);
      });} catch(e){arg.revert();notify(message(e));}
      return;
    }
    const moved={...ev.block,start_at:instant.parse(arg.event.start.toISOString()),end_at:instant.parse(arg.event.end.toISOString())};
    const start=span(moved,zone);
    const lockedConflict=occurrences.some(item=>item.key!==ev.key&&['fixed','protected'].includes(item.block.kind)&&item.start<start.end&&start.start<item.end);
    if(lockedConflict){arg.revert();notify('Move rejected. It overlaps a fixed or protected event.');return;}
    if(occurrences.some(item=>item.key!==ev.key&&item.block.kind!=='actual'&&item.start<start.end&&start.start<item.end)) notify('Conflict flagged. Existing flexible event remains unchanged.');
    try {
      await repo.transact(s=>{
        const live=s.records.calendar_blocks.find(b=>b.id===ev.row!.id);
        if(!live||s.revisions[live.id]!==state.revisions[live.id]) throw Error('Event changed.');
        return batch(s,[{...base(s,'calendar_blocks',live),action:'update',fields:{start_at:moved.start_at as never,end_at:moved.end_at as never}}]);
      });
    } catch(e){arg.revert();notify(message(e));}
  }
  function select(arg:DateSelectArg) {
    const day=arg.startStr.slice(0,10);
    if(arg.allDay) open(undefined,day,true);
    else setDraft({...initial(zone,arg.start.getTime()),start:localInput(arg.start.getTime(),zone),end:localInput(arg.end.getTime(),zone)});
  }
  async function remove() {
    if(!draft||(!draft.block&&!draft.series)) return;
    try {
      if(draft.series) await repo.transact(s=>{
        const exception=s.records.recurrence_exceptions.find(r=>r.rule_id===draft.series!.id&&r.occurrence_key===draft.occurrence&&!r.deleted_at);
        const ops:import('../../domain/ports').Mutation[]=[];
        if(exception) ops.push({...base(s,'recurrence_exceptions',exception),action:'update' as const,fields:{action:'skip' as const,replacement_block_id:null}});
        else ops.push({...base(s,'recurrence_exceptions'),action:'create' as const,base_version:0 as const,fields:{rule_id:draft.series!.id,occurrence_key:localDate.parse(draft.occurrence!),action:'skip' as const,replacement_block_id:null}});
        if(draft.block) ops.push({...base(s,'calendar_blocks',draft.block),action:'delete' as const});
        return batch(s,ops);
      });
      else await repo.transact(s=>batch(s,[{...base(s,'calendar_blocks',draft.block!),action:'delete'}]));
      setDraft(null);
    }catch(e){fail(message(e));}
  }
  const title='Calendar';
  return <><PageHeader title={title} actions={<Button onClick={()=>open()}><Plus/>Add event</Button>}>
    <p>{new Intl.DateTimeFormat(state.workspace.locale,{dateStyle:'full',timeZone:zone}).format(new Date(current))} · {zone}</p></PageHeader>
    <details><summary>Import schedule or roadmap</summary><SourceImporter local={local}/></details>
    <Daily initialDate={date} schedule={t=>{
      const start=Temporal.PlainDate.from(t.due_date!).toPlainDateTime(state.workspace.settings.daily_start);
      setDraft({...initial(zone,Date.parse(current)),title:t.title,task:t.id,start:start.toString({smallestUnit:'minute'}),end:start.add({minutes:t.estimated_min??30}).toString({smallestUnit:'minute'})});fail('');
    }}/>
    <Card className="calendar-card"><FullCalendar initialDate={localDate.safeParse(date).data} plugins={[dayGridPlugin,timeGridPlugin,multiMonthPlugin,interactionPlugin,luxonPlugin]} initialView="timeGridWeek" timeZone={zone}
      firstDay={state.workspace.week_start % 7}
      headerToolbar={{left:'prev,next today',center:'title',right:'timeGridDay,timeGridWeek,dayGridMonth,multiMonthYear'}} selectable selectMirror editable eventStartEditable eventDurationEditable
      slotMinTime={`${state.workspace.settings.daily_start}:00`} slotMaxTime={`${state.workspace.settings.daily_end}:00`} events={input}
      datesSet={arg=>setWindow({start:arg.start.getTime(),end:arg.end.getTime()})} select={select}
      eventClick={(arg:EventClickArg)=>open((arg.event.extendedProps.event as ReturnType<typeof events>[number]))}
      eventDrop={move} eventResize={move} eventClassNames={arg=>blocked.has((arg.event.extendedProps.event as ReturnType<typeof events>[number]).key)?['has-conflict']:[]}/>
    <div className="calendar-legend"><span>Fixed</span><span>Flexible</span><span>Protected</span><span>Actual</span><AlertTriangle/> Conflicts stay visible</div>
    </Card>
    {notice&&<p role="status">{notice}</p>}
    {draft&&<Dialog title={draft.series?'Edit recurring event':'Edit calendar event'} close={()=>!busy&&setDraft(null)}>
      <form className="stack" onSubmit={e=>{e.preventDefault();void save(draft);}}>
        {draft.series&&<Field label="Apply edit to" kind="select" value={draft.mode} onChange={e=>setDraft({...draft,mode:e.target.value as Draft['mode']})}><option value="one">This occurrence</option><option value="series">Entire series</option></Field>}
        <Field label="Event title" required maxLength={200} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/>
        <div className="pair"><Field label="Kind" kind="select" value={draft.kind} onChange={e=>setDraft({...draft,kind:e.target.value as Block['kind']})}>{['flexible','fixed','protected','actual'].map(k=><option key={k}>{k}</option>)}</Field>
          <Field label="Task link" kind="select" value={draft.task} onChange={e=>setDraft({...draft,task:e.target.value})}><option value="">No task</option>{state.records.tasks.filter(t=>!t.deleted_at).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</Field></div>
        <label><input type="checkbox" checked={draft.allDay} onChange={e=>{
          const allDay=e.target.checked;
          if(allDay) {
            const start=Temporal.PlainDateTime.from(draft.start).toPlainDate();
            setDraft({...draft,allDay:true,start:start.toString(),end:start.add({days:1}).toString()});
          } else {
            const start=Temporal.PlainDate.from(draft.start).toZonedDateTime(zone).toPlainDateTime();
            const end=Temporal.PlainDate.from(draft.end).toZonedDateTime(zone).toPlainDateTime();
            setDraft({...draft,allDay:false,start:start.toString({smallestUnit:'minute'}),end:end.toString({smallestUnit:'minute'})});
          }
        }}/> All day (end date exclusive)</label>
        <Field label="Start" type={draft.allDay?'date':'datetime-local'} required value={draft.start} onChange={e=>setDraft({...draft,start:e.target.value})}/>
        <Field label="End (exclusive for all-day)" type={draft.allDay?'date':'datetime-local'} required value={draft.end} onChange={e=>setDraft({...draft,end:e.target.value})}/>
        {!draft.series&&<Field label="Recurrence rule (RFC 5545 subset)" placeholder="FREQ=WEEKLY;BYDAY=MO,WE;COUNT=8" value={draft.rule} onChange={e=>setDraft({...draft,rule:e.target.value})}/>}
        <p>Times use {zone}. Ambiguous and nonexistent local times are rejected. Fixed and protected blocks are never moved by planning.</p>
        {error&&<p role="alert">{error}</p>}
        <div className="pair"><Button loading={busy} type="submit">Save event</Button>{(draft.block||draft.series)&&<Button type="button" variant="destructive" onClick={remove}>{draft.series?'Skip occurrence':'Delete event'}</Button>}</div>
      </form></Dialog>}
  </>;
}
