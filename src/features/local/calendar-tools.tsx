import { useEffect,useRef,useState } from 'react';
import { Draggable } from '@fullcalendar/interaction';
import { Temporal } from '@js-temporal/polyfill';
import { Button,Card,Dialog,Field } from '../../components/ui';
import { calendarStamp,localInput,shiftBlock } from '../../domain/calendar';
import { blockFields,type Task } from '../../domain/entities';
import { parseQuickAdd } from '../../domain/planner';
import type { LocalDate } from '../../domain/time';
import type { Event,Block } from '../../domain/recurrence';
import { base,batch } from './planning';
import { slot,type Draft } from './event-editor';
import { message } from './service';
import type { Local } from './settings';
import type { UUID } from '../../domain/ids';

export function TaskTray({tasks,pick}:{tasks:Task[];pick:(t:Task)=>void}){
  const ref=useRef<HTMLDivElement>(null);
  const [query,search]=useState('');
  useEffect(()=>{
    const drag=new Draggable(ref.current!,{itemSelector:'[data-task]',eventData:el=>({title:el.innerText,create:false,duration:{minutes:Number(el.dataset.minutes)}})});
    return ()=>drag.destroy();
  },[]);
  const matches=tasks.filter(t=>!['done','archived','blocked'].includes(t.status)&&t.title.toLowerCase().includes(query.toLowerCase()));
  return <Card><Field label="Find a task" value={query} onChange={e=>search(e.target.value)}/><small>Drag into a time slot or select a task to review its time.</small>
    <div className="task-tray" ref={ref}>{matches.slice(0,30).map(t=><button key={t.id} data-task={t.id} data-minutes={t.estimated_min??30} onClick={()=>pick(t)}>{t.title} · {t.estimated_min??30} min</button>)}{!matches.length&&<p>No available tasks.</p>}</div></Card>;
}

export function Capture({today,date,open}:{today:LocalDate;date:string;open:(d:Draft)=>void}){
  const [text,change]=useState('');
  return <form className="cal-capture" onSubmit={e=>{
    e.preventDefault();
    const matches=[...text.matchAll(/\bat ([01]\d|2[0-3]):([0-5]\d)\b(?!\s*(?:am|pm))/gi)];
    const time=matches.length===1?matches[0]:undefined;
    const {draft,ambiguous}=parseQuickAdd(time?text.replace(time[0],''):text,today);
    const start=`${draft.due_date??date}T${time?time[1]+':'+time[2]:'09:00'}`;
    open({...slot(start,draft.estimated_min??60),title:draft.title,warning:[...ambiguous,'Review the date, time and duration before saving.'].join(' ')});
  }}><Field label="Quick event" required maxLength={200} placeholder="Review tomorrow at 14:30 for 45 min" value={text} onChange={e=>change(e.target.value)}/><Button type="submit">Review event</Button></form>;
}

export function describe(b:Block,zone:string){return b.all_day?`${b.start_date} – ${b.end_date} (exclusive)`:localInput(Date.parse(b.start_at!),zone).replace('T',' ')+' – '+localInput(Date.parse(b.end_at!),zone).replace('T',' ');}

export function BulkMove({local,items,close,saved}:{local:Local;items:Event[];close:()=>void;saved:(id:UUID)=>void}){
  const [source]=useState(()=>local.state),[available]=useState(()=>items.filter(e=>e.row&&!e.series&&e.block.kind==='flexible'&&e.block.status==='planned'));
  const zone=source.workspace.timezone;
  const [keys,select]=useState<string[]>([]),[days,day]=useState('1'),[minutes,min]=useState('0');
  const [busy,wait]=useState(false),[error,fail]=useState('');
  const [preview,show]=useState<{item:Event;block:Block}[]>();
  async function apply(){
    if(!preview)return;
    wait(true);
    try {const result=await local.repo.editCalendar(calendarStamp(source),s=>batch(s,preview.map(({item,block})=>({...base(s,'calendar_blocks',item.row),action:'update',fields:block}))));saved(result.operation_id);}
    catch(e){fail(message(e));wait(false);}
  }
  return <Dialog title="Move events" close={()=>!busy&&close()}><div className="stack"><p>Flexible events in this view · {zone}</p>
    {preview?<>{preview.map(({item,block})=><p key={item.key}><b>{block.title}</b><small>{describe(item.block,zone)} → {describe(block,zone)}</small></p>)}<Button variant="secondary" disabled={busy} onClick={()=>{show(undefined);fail('');}}>Change selection</Button><Button loading={busy} onClick={apply}>Apply moves</Button></>:<>
      {!available.length&&<p>No standalone flexible events to move.</p>}
      {available.map(e=><label key={e.key}><input type="checkbox" checked={keys.includes(e.key)} onChange={ev=>select(ev.target.checked?[...keys,e.key]:keys.filter(k=>k!==e.key))}/> {e.block.title} · {describe(e.block,zone)}</label>)}
      <div className="pair"><Field label="Days" type="number" value={days} onChange={e=>day(e.target.value)}/><Field label="Minutes" type="number" value={minutes} onChange={e=>min(e.target.value)}/></div>
      <Button disabled={!keys.length} onClick={()=>{try{fail('');show(available.filter(e=>keys.includes(e.key)).map(item=>({item,block:shiftBlock(blockFields.strip().parse(item.block),zone,Number(days),Number(minutes))})));}catch(e){fail(message(e));}}}>Preview moves</Button></>}
    {error&&<p role="alert">{error}</p>}</div></Dialog>;
}

export const localDay=(date:string,days:number)=>Temporal.PlainDate.from(date).add({days}).toString();
