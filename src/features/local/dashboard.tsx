import { useContext, useEffect, useState } from 'react';
import { ArrowRight, CalendarDays, Clock3, Flag, LayoutGrid, Plus } from 'lucide-react';
import { WorkspaceContext } from '../../components/shell';
import { RouteLink } from '../../components/navigation';
import { Button, Card, EmptyState, PageHeader, Progress, SectionHeader } from '../../components/ui';
import { defaultLayout, widgets, type Breakpoint } from '../../domain/dashboard';
import { dateAt, zoned } from '../../domain/planner';
import { availability } from '../../domain/schedule';
import { minute } from '../../domain/recurrence';
import { LayoutEditor } from './layout-editor';
import { Focus } from './focus';
import { Scheduler } from './scheduler';
import { dueLabel, TaskList } from './tasks';

function breakpoint():Breakpoint {
  return matchMedia('(min-width: 1024px)').matches?'desktop':matchMedia('(min-width: 768px)').matches?'tablet':'mobile';
}

function duration(minutes:number) {
  return minutes<60?`${minutes}m`:`${Math.floor(minutes/60)}h ${minutes%60}m`;
}

export function Dashboard() {
  const {local,current,tasks,edit}=useContext(WorkspaceContext)!;
  const {workspace,records}=local.state;
  const zone=workspace.timezone;
  const today=dateAt(current,zone);
  const [screen,setScreen]=useState(breakpoint);
  const [editing,customize]=useState<Breakpoint>();
  useEffect(()=>{
    const update=()=>setScreen(breakpoint());
    window.addEventListener('resize',update);
    return ()=>window.removeEventListener('resize',update);
  },[]);
  const layout=workspace.settings.dashboard_layouts?.[screen]??defaultLayout(screen);
  const date=new Intl.DateTimeFormat(workspace.locale,{dateStyle:'full',timeZone:zone}).format(new Date(current));
  const time=new Intl.DateTimeFormat(workspace.locale,{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:zone});
  const top=tasks.filter(t=>t.top_date===today && t.status!=='archived').sort((a,b)=>Number(a.top_rank)-Number(b.top_rank));
  const free=[1,2,3].find(n=>!top.some(t=>t.top_rank===n));
  const inbox=tasks.filter(t=>t.status==='inbox').sort((a,b)=>b.created_at.localeCompare(a.created_at));
  const targets=tasks.filter(t=>t.due_date===today && t.status!=='archived').sort((a,b)=>a.sort_order-b.sort_order);
  const topics=records.study_topics.filter(t=>!t.deleted_at);
  const mastered=topics.filter(t=>t.status==='mastered').length;
  const upcoming=[
    ...tasks.filter(t=>(t.due_date||t.due_at)&&t.status!=='done'&&t.status!=='archived').map(t=>({id:t.id,title:t.title,date:dueLabel(t,zone)!,taskId:t.id,href:'/tasks'})),
    ...records.conference_submissions.filter(s=>!s.deleted_at&&!['submitted','accepted','rejected','withdrawn'].includes(s.status)&&(s.deadline_date||s.deadline_at)).map(s=>({id:s.id,title:`${s.venue} submission`,date:s.deadline_at?zoned(s.deadline_at,zone).toPlainDateTime().toString({smallestUnit:'minute'}).replace('T',' '):s.deadline_date!,href:`/research/${s.paper_id}`,taskId:s.task_id})),
    ...records.opportunities.filter(o=>!o.deleted_at&&!['rejected','closed','offer'].includes(o.stage)&&(o.deadline_date||o.deadline_at)).map(o=>({id:o.id,title:`${o.company} · ${o.role}`,date:o.deadline_at?zoned(o.deadline_at,zone).toPlainDateTime().toString({smallestUnit:'minute'}).replace('T',' '):o.deadline_date!,href:'/career',taskId:o.next_task_id})),
  ].sort((a,b)=>(a.date+(a.date.length===10?' 23:59':'')).localeCompare(b.date+(b.date.length===10?' 23:59':'')));
  const calendar=`/calendar?date=${today}`;
  let day:ReturnType<typeof availability>|undefined;
  try { day=availability(local.state,today,1,current); } catch { /* Keep unrelated widgets usable. */ }
  const scheduleError=<p role="alert">Could not calculate today’s schedule. Check availability and recurring events.</p>;
  const blocks=day?day.items.filter(e=>e.end>Date.parse(current)&&e.start<day.end):[];
  const gaps=day?.gaps(day.items)[0]??[];
  const openMinutes=gaps.reduce((n,g)=>n+Math.floor((g.end-g.start)/minute),0);
  const startOfWindow=zoned(current,zone).withPlainTime(workspace.settings.daily_start).epochMilliseconds;
  const endOfWindow=zoned(current,zone).withPlainTime(workspace.settings.daily_end).epochMilliseconds;
  const percent=(ms:number)=>`${100*ms/Math.max(1,endOfWindow-startOfWindow)}%`;
  const completed=top.filter(t=>t.status==='done').length;
  const renderers={
    timeline:()=> <Card className="timeline"><SectionHeader title={widgets.timeline}><RouteLink href={calendar}>Calendar <ArrowRight/></RouteLink></SectionHeader>
      <div className="now-marker"><Clock3/> Now · {time.format(new Date(current))}<span>{zone}</span></div>
      {!day?scheduleError:blocks.length?<ol>{blocks.slice(0,5).map(({key,block,start,end})=><li key={key} className="teal">
        <time>{block.all_day?'Day':time.format(start)}</time><div className="block-info"><div><b>{block.title}</b>
        <small>{block.all_day?'All day':`Until ${time.format(end)}`} · {block.kind}{start<=Date.parse(current)?' · In progress':''}</small></div></div>
      </li>)}</ol>:<EmptyState>No more planned events today. <RouteLink href={calendar}>Schedule an event</RouteLink></EmptyState>}
      {blocks.length>5 && <RouteLink href={calendar}>View all {blocks.length} events</RouteLink>}</Card>,
    priorities:()=> <Card className="priorities"><SectionHeader title={widgets.priorities}><RouteLink href="/tasks">Tasks <ArrowRight/></RouteLink></SectionHeader>
      {top.length>0 && <div className="completion">{completed} of {top.length} complete<Progress label="Priorities completed" value={completed} total={top.length}/></div>}
      <TaskList local={local} tasks={top} edit={edit} empty="Star up to three tasks to focus on today."/>
      {free && <Button variant="secondary" onClick={()=>edit(undefined,free)}><Plus/>Add priority</Button>}</Card>,
    availability:()=> <Card className="capacity"><SectionHeader title={widgets.availability}><RouteLink href="/settings">Edit availability <ArrowRight/></RouteLink></SectionHeader>
      {day?<><strong>{duration(day.capacity)}</strong><small>Plannable from {duration(openMinutes)} open after commitments and buffers{day.capacity<openMinutes?' · Limited by your check-in':''}</small>
        <div className="capacity-track" aria-hidden="true">{gaps.map(g=><span key={g.start} style={{left:percent(g.start-startOfWindow),width:percent(g.end-g.start)}}/>)}</div>
        <div className="capacity-scale"><span>{workspace.settings.daily_start}</span><span>{workspace.settings.daily_end}</span></div>
        {openMinutes>0 && <div className="free-slots">{gaps.slice(0,3).map(g=><RouteLink key={g.start} href={calendar}>{time.format(g.start)}–{time.format(g.end)}</RouteLink>)}{gaps.length>3 && <RouteLink href={calendar}>+{gaps.length-3} more</RouteLink>}</div>}
        {!day.capacity && <RouteLink href="/planning">Review planning options <ArrowRight/></RouteLink>}</>:scheduleError}</Card>,
    deadlines:()=> <Card><SectionHeader title={widgets.deadlines}><RouteLink href="/tasks">View tasks <ArrowRight/></RouteLink></SectionHeader>
      {upcoming.length?upcoming.slice(0,5).map(item=>{
        const linked=tasks.find(t=>t.id===item.taskId);
        const label=<><Flag/><b>{item.title}</b><span>{item.date}{linked&&item.href!=='/tasks'?' · Open next task':''}</span></>;
        return linked?<button key={item.id} className="deadline w-full text-left" onClick={()=>edit(linked)}>{label}</button>:<RouteLink key={item.id} className="deadline w-full" href={item.href}>{label}</RouteLink>;
      }):<EmptyState>No open deadlines.</EmptyState>}{upcoming.length>5&&<small>Showing the earliest 5 of {upcoming.length} deadlines.</small>}</Card>,
    inbox:()=> <Card><SectionHeader title={widgets.inbox}><RouteLink href="/tasks">All tasks <ArrowRight/></RouteLink></SectionHeader>
      <TaskList local={local} tasks={inbox.slice(0,5)} edit={edit} empty="Your inbox is clear. Add a task when you're ready."/>
      {inbox.length>5&&<RouteLink href="/inbox">See all {inbox.length} inbox tasks</RouteLink>}</Card>,
    study:()=> <Card className="study-summary"><SectionHeader title={widgets.study}><RouteLink href="/study">Open Study <ArrowRight/></RouteLink></SectionHeader>
      {topics.length?<><strong>{mastered} / {topics.length}</strong><small>Topics independently mastered</small><Progress label="Topics mastered" value={mastered} total={topics.length}/>
        <p>{topics.filter(t=>t.status!=='not_started'&&t.status!=='mastered').length} topics in progress</p></>:<EmptyState>Import a roadmap in Study to track your progress.</EmptyState>}</Card>,
    focus:()=> <Focus local={local} compact/>,
    planning:()=> <Scheduler compact/>,
    targets:()=> <Card><SectionHeader title={widgets.targets}><RouteLink href={calendar}>Daily plan <ArrowRight/></RouteLink></SectionHeader>
      {targets.length>0 && <small>{targets.filter(t=>t.status==='done').length} of {targets.length} targets complete</small>}
      <TaskList local={local} tasks={targets.slice(0,5)} edit={edit} empty="No targets for today. Add dated work in Calendar."/></Card>,
  };
  return <div className="today-dashboard"><PageHeader title="Today" actions={<div className="today-actions">
    <Button variant="secondary" onClick={()=>customize(screen)}><LayoutGrid/>Customize</Button>
    <Button onClick={()=>edit()}><Plus/>Add task</Button></div>}>
    <div className="date"><CalendarDays/>{date}<span>{workspace.name}</span></div></PageHeader>
    <div className="widget-grid">{layout.filter(row=>!row.hidden).map(row=><div key={row.id} data-widget={row.id} data-size={row.size}>{renderers[row.id]()}</div>)}</div>
    {editing && <LayoutEditor local={local} screen={editing} close={()=>customize(undefined)}/>}
  </div>;
}
