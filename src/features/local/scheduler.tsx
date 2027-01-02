'use client';
import { useContext,useState } from 'react';
import { ArrowRight,CalendarRange,RefreshCw } from 'lucide-react';
import { WorkspaceContext } from '../../components/shell';
import { RouteLink } from '../../components/navigation';
import { Button,Card,Dialog,Field,PageHeader,SectionHeader } from '../../components/ui';
import { dateAt } from '../../domain/planner';
import { proposal,applyPlan } from './planning';
import type { UUID } from '../../domain/ids';
import { message } from './service';
import type { Local } from './settings';
import type { Instant } from '../../domain/time';
import type { Task } from '../../domain/entities';

function label(task:Task) {return `${task.title} · ${task.estimated_min??'?'} min`;}
export function Review({local,current,days,close}:{local:Local;current:Instant;days:number;close:()=>void}) {
  const short=(s:string)=>new Date(s).toLocaleString(local.state.workspace.locale,{dateStyle:'short',timeStyle:'short',timeZone:local.state.workspace.timezone});
  const input={first:dateAt(current,local.state.workspace.timezone),days,now:current,replan:true};
  const [plan,setPlan]=useState(()=>proposal(local.state,input));
  const [selected,choose]=useState<Set<UUID>>(()=>new Set(plan.changes.map(c=>c.task.id)));
  const [error,fail]=useState(''),[busy,wait]=useState(false);
  async function apply() {
    wait(true);fail('');
    try {
      const undo=await applyPlan(local.repo,plan,[...selected]);
      local.offerUndo('Plan applied',undo);close();
    } catch(e){fail(message(e));} finally{wait(false);}
  }
  return <Dialog title="Review proposed plan" close={()=>!busy&&close()}>
    <div className="stack">
      <Field label="Scheduling strategy" kind="select" value={plan.request.replan?'move':'keep'} onChange={e=>{
        const next=proposal(local.state,{...input,replan:e.target.value==='move'});
        setPlan(next);choose(new Set(next.changes.map(c=>c.task.id)));fail('');
      }}><option value="move">Replan eligible flexible tasks</option><option value="keep">Keep existing slots and fill gaps</option></Field>
      <small>{plan.request.first} · {days} {days===1?'day':'days'} · {local.state.workspace.timezone}</small>
      <Card><SectionHeader title="Available capacity"/><strong>{plan.capacity} min</strong><small>Buffers, protected time and existing events deducted.</small></Card>
      {plan.warnings.length>0&&<Card><SectionHeader title="Existing conflicts"/>{plan.warnings.map((w,i)=><p key={i} role="status">{w}</p>)}</Card>}
      <section><h3>Proposed changes</h3>{plan.changes.length?plan.changes.map(change=><label className="proposal-row" key={change.task.id}>
        <input type="checkbox" checked={selected.has(change.task.id)} onChange={e=>choose(s=>{const n=new Set(s);if(e.target.checked)n.add(change.task.id);else n.delete(change.task.id);return n;})}/>
        <span><b>{label(change.task)}</b><small>{change.previous.map(b=>b.start_at&&`${short(b.start_at)}–${short(b.end_at!)}`).join(', ')||'Unscheduled'} <ArrowRight/> {change.next.map(b=>`${short(b.start_at!)}–${short(b.end_at!)}`).join(', ')}</small></span>
      </label>):<p>No feasible schedule changes.</p>}</section>
      <section><h3>Unscheduled</h3>{plan.unscheduled.length?plan.unscheduled.map(item=><p className="notice" key={item.task.id}><b>{item.task.title}</b> · {item.minutes??'No estimate'} min · {item.reason}</p>):<p>Every eligible task fits.</p>}</section>
      <p>Only selected tasks change. Existing fixed, protected, completed and started blocks remain unchanged.</p>
      {error&&<p role="alert">{error}</p>}
      <Button loading={busy} disabled={!selected.size} onClick={apply}>Apply selected changes</Button>
    </div>
  </Dialog>;
}
export function Scheduler({compact=false}:{compact?:boolean}) {
  const {local,current}=useContext(WorkspaceContext)!;
  const [review,setReview]=useState(false);
  const [days,setDays]=useState(7);
  const start=local.state.records.planner_checkins.find(c=>c.local_date===dateAt(current,local.state.workspace.timezone));
  const card=<Card className="stack"><h2><CalendarRange/> Plan work</h2>
    <p>Build a deterministic proposal from your availability, deadlines, energy check-in and existing events.</p>
    <div className="pair"><Field label="Plan range" kind="select" value={days} onChange={e=>setDays(Number(e.target.value))}><option value="1">Today</option><option value="7">Next 7 days</option></Field>
      <Button onClick={()=>setReview(true)}><RefreshCw/>Preview plan</Button></div>
    <details><summary>Today's planning check-in</summary><Checkin local={local} current={current} existing={start}/></details>
  </Card>;
  if(review) return <Review local={local} current={current} days={days} close={()=>setReview(false)}/>;
  return compact?<div className="widget-tool">{card}<RouteLink href="/planning">Open Planning</RouteLink></div>:<><PageHeader title="Planning"/><div className="max-w-2xl">{card}</div></>;
}
function Checkin({local,current,existing}:{local:Local;current:Instant;existing?:Local['state']['records']['planner_checkins'][number]}) {
  const [energy,setEnergy]=useState(existing?.energy??'normal'),[mode,setMode]=useState(existing?.mode??local.state.workspace.settings.mode),[capacity,setCapacity]=useState<number|''>(existing?.capacity_min??''),[error,fail]=useState('');
  const date=dateAt(current,local.state.workspace.timezone);
  return <form className="stack" onSubmit={async e=>{
    e.preventDefault();
    try{await local.repo.transact(s=>{
      const row=s.records.planner_checkins.find(c=>!c.deleted_at&&c.local_date===date);
      const baseRow={local_date:localDate.parse(date),energy:enums.energy.parse(energy),mode:enums.planner_mode.parse(mode),capacity_min:capacity===''?null:Number(capacity),note:null};
      const b=requireBase(s,'planner_checkins',row);
      return requireBatch(s,[row?{...b,action:'update',fields:baseRow}:{...b,action:'create',base_version:0,fields:baseRow}]);
    });fail('Saved.');}catch(e){fail(e instanceof Error?e.message:'Could not save.');}
  }}>
    <div className="pair"><Field label="Energy" kind="select" value={energy} onChange={e=>setEnergy(e.target.value as typeof energy)}><option>low</option><option>normal</option><option>high</option></Field>
    <Field label="Planning mode" kind="select" value={mode} onChange={e=>setMode(e.target.value as typeof mode)}><option>normal</option><option>exam</option><option>placement</option><option>research</option></Field></div>
    <Field label="Capacity cap (minutes, optional)" type="number" min={0} max={1440} value={capacity} onChange={e=>setCapacity(e.target.value===''?'':Number(e.target.value))}/>
    {error&&<p role="status">{error}</p>}<Button type="submit">Save check-in</Button>
  </form>;
}
import {base as requireBase,batch as requireBatch} from './planning';
import {enums} from '../../domain/enums';
import {localDate} from '../../domain/time';
