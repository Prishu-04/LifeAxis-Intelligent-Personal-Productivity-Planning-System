'use client';
import { useContext,useState } from 'react';
import Link from 'next/link';
import { Temporal } from '@js-temporal/polyfill';
import { WorkspaceContext } from '../../components/shell';
import { Button,Card,Dialog,Field,SectionHeader } from '../../components/ui';
import { dateAt } from '../../domain/planner';
import { localDate } from '../../domain/time';
import type { EntityMap,Task } from '../../domain/entities';
import { addWork } from './import';
import { editable,message,now,writeTask } from './service';

export function ScheduleWork({date,topic,category='Other work',close}:{date:string;topic?:EntityMap['study_topics'];category?:string;close:()=>void}){
  const {local}=useContext(WorkspaceContext)!;
  const [busy,wait]=useState(false),[error,fail]=useState('');
  return <Dialog title="Schedule work" close={()=>!busy&&close()}><form className="stack" onSubmit={async e=>{
    e.preventDefault();const form=new FormData(e.currentTarget),get=(key:string)=>String(form.get(key)??'').trim();wait(true);
    try{await addWork(local.repo,{title:get('title'),date:localDate.parse(get('date')),start:get('time'),category:get('category'),notes:get('notes'),minutes:Number(get('minutes')),topic:topic?.id});close();}
    catch(e){fail(message(e));}finally{wait(false);}
  }}>
    <Field label="Work title" name="title" required maxLength={200} defaultValue={topic?.title}/>
    <Field label="Track" name="category" required maxLength={80} defaultValue={category.slice(0,80)}/>
    <Field label="Work date" name="date" type="date" required defaultValue={date}/>
    <div className="pair"><Field label="Start time (optional)" name="time" type="time"/><Field label="Minutes" name="minutes" type="number" required min={1} max={1440} defaultValue={topic?.estimated_min??30}/></div>
    <Field label="Work notes" name="notes" kind="textarea" maxLength={20000} defaultValue={topic?.description??''}/>
    <p>Leave the time blank for a daily target. A start time also books a calendar block in {local.state.workspace.timezone}.</p>
    {error&&<p role="alert">{error}</p>}<Button type="submit" loading={busy}>Save work</Button>
  </form></Dialog>;
}

export function Daily({schedule}:{schedule:(task:Task)=>void}){
  const {local,current,tasks,edit}=useContext(WorkspaceContext)!;
  const today=dateAt(current,local.state.workspace.timezone);
  const [anchor,jump]=useState<string>(()=>typeof window==='undefined'?today:localDate.safeParse(new URLSearchParams(window.location.search).get('date')).data??today),[adding,add]=useState(''),[error,fail]=useState(''),[busy,wait]=useState(false);
  const [track,filter]=useState(''),[project,setProject]=useState(false);
  const weekend='projects & research';
  const labels=Object.fromEntries(local.state.records.import_runs.filter(r=>!r.deleted_at).flatMap(r=>Object.entries(r.summary).filter(([key])=>key.startsWith('day/'))));
  const work=tasks.filter(t=>t.due_date&&t.status!=='archived');
  const tracks=[...new Set([...work].sort((a,b)=>a.sort_order-b.sort_order).map(t=>t.tags[0]??'Other work').concat(weekend))];
  const first=Temporal.PlainDate.from(anchor),days=Array.from({length:7},(_,i)=>first.add({days:i}));
  const visible=work.filter(t=>!track||(t.tags[0]??'Other work')===track);
  const columns=track?[track]:tracks.filter(k=>k===weekend||visible.some(t=>(t.tags[0]??'Other work')===k&&t.due_date!>=anchor&&t.due_date!<=days[6]!.toString()));
  const booked=new Set(local.state.records.calendar_blocks.filter(b=>!b.deleted_at&&b.status==='planned').map(b=>b.task_id));
  const done=visible.filter(t=>t.status==='done').length;
  return <Card className="stack"><SectionHeader title="Daily targets"><Button onClick={()=>add(anchor)}>Add work</Button></SectionHeader>
    <div className="filters"><Button variant="secondary" onClick={()=>jump(first.subtract({days:7}).toString())}>Previous week</Button>
      <Field label="Jump to date" type="date" value={anchor} onChange={e=>{if(localDate.safeParse(e.target.value).success)jump(e.target.value);}}/>
      <Button variant="secondary" onClick={()=>jump(first.add({days:7}).toString())}>Next week</Button>
      <Button variant="secondary" onClick={()=>jump(today)}>Today’s targets</Button>
      <Field label="Filter track" kind="select" value={track} onChange={e=>filter(e.target.value)}><option value="">All tracks</option>{tracks.map(k=><option key={k}>{k}</option>)}</Field>
      <Link href="/planning">Preview time slots</Link></div>
    <label>{done} / {visible.length} targets complete across all dates <progress value={done} max={visible.length||1}/></label>
    {error&&<p role="alert">{error}</p>}
    <div className="daily-scroll"><table><thead><tr><th scope="col">Date</th>{columns.map(k=><th scope="col" key={k}><Link href={`/study?find=${encodeURIComponent(k.split(" & ")[0]!)}`}>{k}</Link></th>)}</tr></thead>
      <tbody>{days.map(day=>{const date=day.toString();return <tr key={date} className={day.dayOfWeek>5?'weekend':''}><th scope="row">{day.toLocaleString('en',{weekday:'short',day:'numeric',month:'short'})}<br/>{labels[`day/${date}`]}<Button variant="ghost" aria-label={`Add work ${date}`} onClick={()=>add(date)}>+ Work</Button></th>
        {columns.map(k=><td key={k}>{visible.filter(t=>t.due_date===date&&(t.tags[0]??'Other work')===k).map(t=><div key={t.id}>
          <label><input type="checkbox" checked={t.status==='done'} disabled={busy} onChange={async e=>{const checked=e.target.checked;wait(true);fail('');try{await writeTask(local.repo,local.state,t,{...editable(t),status:checked?'done':'todo',completed_at:checked?now():null});}catch(e){fail(message(e));}finally{wait(false);}}}/> {t.title}</label>
          {t.description&&<details><summary>Details</summary><p style={{whiteSpace:'pre-wrap'}}>{t.description}</p></details>}
          <Button variant="ghost" onClick={()=>edit(t)}>Edit</Button>{booked.has(t.id)?'Booked':t.status!=='done'&&<Button variant="ghost" onClick={()=>schedule(t)}>Set time</Button>}
        </div>)}{k===weekend&&day.dayOfWeek>5&&<Button variant="secondary" onClick={()=>{setProject(true);add(date);}}>+ Project or research</Button>}</td>)}
      </tr>;})}</tbody></table></div>
    {adding&&<ScheduleWork date={adding} category={project?weekend:track||undefined} close={()=>{add('');setProject(false);}}/>}
  </Card>;
}
