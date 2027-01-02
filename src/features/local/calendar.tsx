'use client';
import { useContext,useEffect,useMemo,useRef,useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import multiMonthPlugin from '@fullcalendar/multimonth';
import interactionPlugin from '@fullcalendar/interaction';
import luxonPlugin from '@fullcalendar/luxon3';
import type { EventDropArg } from '@fullcalendar/core';
import type { EventResizeDoneArg } from '@fullcalendar/interaction';
import { Temporal } from '@js-temporal/polyfill';
import { ChevronLeft,ChevronRight,LockKeyhole,Plus,SlidersHorizontal } from 'lucide-react';
import { z } from 'zod';
import { WorkspaceContext } from '../../components/shell';
import { Button,Card,Field,IconButton,PageHeader } from '../../components/ui';
import { calendarStamp,localInput,resolveTime } from '../../domain/calendar';
import type { Task } from '../../domain/entities';
import { enums } from '../../domain/enums';
import type { UUID } from '../../domain/ids';
import { dateAt } from '../../domain/planner';
import { events,conflicts,iso,midnight,minute,type Event } from '../../domain/recurrence';
import { localDate } from '../../domain/time';
import { base,batch } from './planning';
import { message } from './service';
import { Daily } from './daily';
import { SourceImporter } from './study';
import { Review } from './scheduler';
import { EventEditor,fromEvent,slot,type Draft } from './event-editor';
import { BulkMove,Capture,describe,localDay,TaskTray } from './calendar-tools';

const views=z.enum(['timeGridDay','timeGridWeek','dayGridMonth','multiMonthYear','agenda']);
const names=['Day','Week','Month','Year','Agenda'];
const preferences=z.object({view:views,date:localDate,domain:z.string(),kind:z.string(),account:z.enum(['all','local'])});
const editable=(e:Event)=>e.block.kind==='flexible'&&e.block.status==='planned';

export function Calendar({date}:{date?:string}) {
  const {local,current,tasks}=useContext(WorkspaceContext)!;
  const {state,repo}=local,{workspace,records}=state,{timezone:zone,locale,settings}=workspace;
  const today=dateAt(current,zone),key=`lifeaxis.calendar.${workspace.id}`;
  const [prefs,set]=useState(()=>{
    let stored:z.infer<typeof preferences>|undefined;
    try {stored=preferences.safeParse(JSON.parse(localStorage.getItem(key)??'null')).data;} catch { /* Session only */ }
    return preferences.parse({domain:'',kind:'',account:'all',view:matchMedia('(max-width:767px)').matches?'timeGridDay':'timeGridWeek',...stored,date:localDate.safeParse(date).data??stored?.date??today});
  });
  const {date:anchor,view,domain,kind}=prefs;
  const [panel,toggle]=useState(''),[draft,open]=useState<Draft>(),[notice,notify]=useState('');
  const [range,update]=useState(()=>({start:midnight(anchor,zone),end:midnight(localDay(anchor,7),zone)}));
  const swipe=useRef<{x:number;y:number}|null>(null),stamp=useRef<number|null>(null);
  useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(prefs));}catch{/* Session only */}},[key,prefs]);
  function go(value:string){
    const parsed=localDate.safeParse(value);
    if(!parsed.success)return;
    set({...prefs,date:parsed.data});
    if(date) window.history.replaceState(null,'',`/calendar?date=${parsed.data}`);
  }
  function step(n:number){go(Temporal.PlainDate.from(anchor).add(view==='multiMonthYear'?{years:n}:view==='dayGridMonth'?{months:n}:{days:n*(view==='timeGridDay'?1:7)}).toString());}
  const result=useMemo(()=>{
    try{return {items:view==='agenda'?events(state,midnight(anchor,zone),midnight(localDay(anchor,7),zone)):events(state,range.start,range.end)};}
    catch(e){return {items:[],error:message(e)};}
  },[state,range,view,anchor,zone]);
  const blocked=conflicts(result.items);
  const visible=result.items.filter(e=>(!domain||(e.block.domain_id??'none')===domain)&&(!kind||e.block.kind===kind));
  const byId=new Map(visible.map(e=>[e.key,e]));
  const input=visible.map(e=>{
    const b=e.block,color=`var(--event-${b.kind})`;
    return {id:e.key,title:b.title,start:b.start_date??b.start_at!,end:b.end_date??b.end_at!,allDay:b.all_day,editable:editable(e)&&!e.series,backgroundColor:color,borderColor:color,textColor:'var(--event-ink)'};
  });
  function saved(id:UUID){open(undefined);toggle('');notify('');local.offerUndo('Calendar saved',()=>repo.undoCalendar(id));}
  function schedule(t:Task,start=`${anchor}T${settings.daily_start}`){open(slot(start,t.estimated_min??30,t));}
  async function move(arg:EventDropArg|EventResizeDoneArg,resize:boolean){
    const item=byId.get(arg.event.id),ev=arg.event;
    try {
      if(!item?.row||!editable(item)||item.series||!ev.start||!ev.end||ev.allDay!==item.block.all_day) throw Error('Choose an unlocked event and keep the same date type.');
      const start=ev.start.getTime(),end=resize?ev.end.getTime():start+item.end-item.start;
      if(!ev.allDay){
        resolveTime(localInput(start,zone),zone);
        if(resize)resolveTime(localInput(end,zone),zone);
        if('delta' in arg){
          const intended=Temporal.Instant.fromEpochMilliseconds(item.start).toZonedDateTimeISO(zone).toPlainDateTime().add({days:arg.delta.days,milliseconds:arg.delta.milliseconds});
          if(resolveTime(intended.toString(),zone)!==start)throw Error('Time changed at a daylight saving boundary. Use the event form.');
        }
      }
      const fields=ev.allDay?{start_date:localDate.parse(ev.startStr.slice(0,10)),end_date:localDate.parse(ev.endStr.slice(0,10))}:{start_at:iso(start),end_at:iso(end)};
      const row=item.row;
      const result=await repo.editCalendar(stamp.current??calendarStamp(state),s=>batch(s,[{...base(s,'calendar_blocks',row),action:'update',fields}]));
      saved(result.operation_id);
    } catch(e){arg.revert();notify(message(e));}
    finally{stamp.current=null;}
  }
  const dragStart=()=>{stamp.current=calendarStamp(state);notify('');};
  const label=Temporal.PlainDate.from(anchor).toLocaleString(locale,view==='multiMonthYear'?{year:'numeric'}:view==='dayGridMonth'?{month:'long',year:'numeric'}:{dateStyle:'medium'});
  return <div className="planner"><PageHeader title="Calendar" actions={<Button onClick={()=>open(slot(`${anchor}T${settings.daily_start}`))}><Plus/>Add event</Button>}><p>{zone} · Local workspace</p></PageHeader>
    <div className="cal-tools">{[['daily','Daily targets'],['tasks','Tasks to schedule'],['capture','Quick event'],['bulk','Move events'],['plan','Smart reschedule'],['filters','Filters']].map(([id,text])=><Button key={id} variant="secondary" aria-pressed={panel===id} onClick={()=>toggle(panel===id?'':id!)}>{id==='filters'&&<SlidersHorizontal/>}{text}</Button>)}</div>
    {panel==='daily'&&<Daily key={anchor} initialDate={anchor} schedule={t=>schedule(t,`${t.due_date}T${settings.daily_start}`)}/>}
    {panel==='tasks'&&<TaskTray tasks={tasks} pick={t=>schedule(t)}/>}
    {panel==='capture'&&<Capture today={today} date={anchor} open={open}/>}
    {panel==='filters'&&<div className="filters"><Field label="Account" kind="select" value={prefs.account} onChange={e=>set({...prefs,account:e.target.value==='local'?'local':'all'})}><option value="all">All accounts</option><option value="local">Local workspace</option></Field>
      <Field label="Domain filter" kind="select" value={domain} onChange={e=>set({...prefs,domain:e.target.value})}><option value="">All domains</option><option value="none">Unassigned</option>{records.domains.filter(d=>!d.deleted_at).map(d=><option value={d.id} key={d.id}>{d.name}</option>)}</Field>
      <Field label="Event type" kind="select" value={kind} onChange={e=>set({...prefs,kind:e.target.value})}><option value="">All types</option>{enums.block_kind.options.map(k=><option key={k}>{k}</option>)}</Field></div>}
    {(domain||kind||prefs.account!=='all')&&<Button variant="ghost" onClick={()=>set({...prefs,domain:'',kind:'',account:'all'})}>Clear filters · {visible.length} shown</Button>}
    {notice&&<p role="alert">{notice}</p>}{result.error&&<p role="alert">{result.error}</p>}
    <Card className="calendar-card">
      <div className="cal-toolbar"><div className="cal-nav"><IconButton label="Previous period" onClick={()=>step(-1)}><ChevronLeft/></IconButton><strong>{label}</strong><IconButton label="Next period" onClick={()=>step(1)}><ChevronRight/></IconButton>
        <Button variant="ghost" onClick={()=>go(today)}>Today</Button><input aria-label="Calendar date" type="date" value={anchor} onChange={e=>go(e.target.value)}/></div>
        <div className="cal-views">{views.options.map((v,i)=><button className={`fc-${v}-button`} key={v} aria-pressed={view===v} onClick={()=>set({...prefs,view:v})}>{names[i]}</button>)}</div></div>
      <div className="cal-scroll" role="region" aria-label="Calendar view" tabIndex={view==='timeGridWeek'?0:undefined} onScroll={e=>e.currentTarget.style.setProperty('--axis-offset',`${e.currentTarget.scrollLeft}px`)} onTouchStart={e=>{
        const touch=e.touches[0];
        swipe.current=touch&&e.touches.length===1&&view!=='timeGridWeek'&&!(e.target instanceof Element&&e.target.closest('.fc-event'))?{x:touch.clientX,y:touch.clientY}:null;
      }} onTouchEnd={e=>{
        const touch=e.changedTouches[0];
        if(swipe.current&&touch){const dx=touch.clientX-swipe.current.x;if(Math.abs(dx)>Math.max(90,Math.abs(touch.clientY-swipe.current.y)*2))step(dx<0?1:-1);}
        swipe.current=null;
      }}>
      {view==='agenda'?<div className="cal-agenda"><h2>Next 7 days</h2>{!visible.length&&<p>No events in this period.</p>}{visible.map(e=><button key={e.key} onClick={()=>open(fromEvent(e,zone))}><b>{e.block.title}</b><span>{describe(e.block,zone)}</span><small>{e.block.kind} · Local {editable(e)?'':'· Locked'}</small></button>)}</div>:
      <FullCalendar key={`${anchor}-${view}`} initialDate={anchor} plugins={[dayGridPlugin,timeGridPlugin,multiMonthPlugin,interactionPlugin,luxonPlugin]} initialView={view} timeZone={zone} locale={locale}
        firstDay={workspace.week_start%7} headerToolbar={false} nowIndicator stickyHeaderDates height="clamp(440px, 65vh, 900px)" scrollTime={settings.daily_start} dayMaxEvents={3}
        businessHours={{daysOfWeek:[0,1,2,3,4,5,6],startTime:settings.daily_start,endTime:settings.daily_end}}
        selectable selectMirror editable droppable slotDuration="00:15:00" slotLabelInterval="01:00:00" snapDuration="00:15:00" eventLongPressDelay={350} events={input}
        viewDidMount={({el})=>{
          for(const region of el.querySelectorAll<HTMLElement>('.fc-scroller-liquid-absolute,.fc-multimonth')){
            // Keep the calendar's row hierarchy intact when the grid has no events.
            const target=region.querySelector<HTMLElement>('[role="row"]')??region;
            target.tabIndex=0;
            target.title='Calendar dates and times';
          }
        }}
        datesSet={a=>update({start:a.start.getTime(),end:a.end.getTime()})}
        select={a=>open({title:'',start:a.allDay?a.startStr:localInput(a.start.getTime(),zone),end:a.allDay?a.endStr:localInput(a.end.getTime(),zone),allDay:a.allDay})}
        drop={a=>{const t=tasks.find(t=>t.id===a.draggedEl.dataset.task);if(t)schedule(t,a.allDay?`${a.dateStr}T${settings.daily_start}`:localInput(a.date.getTime(),zone));}}
        eventClick={a=>{const item=byId.get(a.event.id);if(item)open(fromEvent(item,zone));}}
        eventDragStart={dragStart} eventResizeStart={dragStart} eventDrop={a=>void move(a,false)} eventResize={a=>void move(a,true)}
        eventClassNames={a=>blocked.has(a.event.id)?['has-conflict']:[]}
        eventContent={a=>{const e=byId.get(a.event.id);if(!e)return a.event.title;
          const b=e.block,description=`${b.kind} · Local${editable(e)?'':' · Locked'}`;
          return <div className="cal-event" title={`${describe(b,zone)} · ${description}`}>{!editable(e)&&<LockKeyhole/>}<b>{b.title}</b> <span>{a.timeText} {description}</span>{a.isMirror&&a.event.start&&a.event.end&&<strong>{localInput(a.event.start.getTime(),zone)} · {Math.round((a.event.end.getTime()-a.event.start.getTime())/minute)} min</strong>}</div>;}}/>}
      </div><div className="calendar-legend"><span>Fixed</span><span>Flexible</span><span>Protected</span><span>Actual</span></div>
      {blocked.size>0&&<p role="status">Overlapping commitments · {result.items.filter(e=>blocked.has(e.key)).map(e=>e.block.title).join(', ')}</p>}
    </Card>
    <details><summary>Import schedule or roadmap</summary><SourceImporter local={local}/></details>
    {panel==='bulk'&&<BulkMove local={local} items={visible} close={()=>toggle('')} saved={saved}/>}
    {panel==='plan'&&<Review local={local} current={current} days={7} close={()=>toggle('')}/>}
    {draft&&<EventEditor initial={draft} local={local} close={()=>open(undefined)} saved={saved}/>}
  </div>;
}
