'use client';

import { Suspense, useContext, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, CalendarDays, Clock3, Flag, Inbox, ListChecks, Plus } from 'lucide-react';
import { WorkspaceContext } from '../../components/shell';
import { Button, Card, EmptyState, Field, PageHeader, SectionHeader, StatCard } from '../../components/ui';
import { daySummary, zoned } from '../../domain/planner';
import { enums } from '../../domain/enums';
import { SettingsPage } from './settings';
import { dueLabel, statusText, TaskList } from './tasks';
import { Calendar } from './calendar';
import { Focus } from './focus';
import { Scheduler } from './scheduler';
import { Study } from './study';
import { University } from './university';
import { Career,Goals,Projects,Research } from './work';

function TaskPage({inbox = false}: {inbox?: boolean}) {
  const {local,edit} = useContext(WorkspaceContext)!;
  const [status,filter] = useState(inbox ? 'inbox' : 'all');
  const [search,find] = useState('');
  const [priority,choose] = useState('');
  const [domain,select] = useState('');
  const records = local.state.records;
  const visible = records.tasks.filter(t => (status==='trash' ? !!t.deleted_at : !t.deleted_at && (status==='all' ? t.status!=='archived' : t.status===status))
    && (!priority || priority===t.priority) && (!domain || domain===t.domain_id)
    && [t.title,...t.tags].join(' ').toLowerCase().includes(search.toLowerCase().trim()))
    .sort((a,b) => b.created_at.localeCompare(a.created_at));
  return <><PageHeader title={inbox ? 'Inbox' : 'Tasks'} actions={<Button onClick={() => edit()}><Plus />Add task</Button>} />
    <Card><div className="filters">
      <Field label="Search tasks" type="search" placeholder="Title or tag" value={search} onChange={e => find(e.target.value)} />
      {inbox ? <Link href="/tasks">All tasks <ArrowRight /></Link> : <Field label="Show" kind="select" value={status} onChange={e => filter(e.target.value)}>
        <option value="all">All tasks</option>{enums.task_status.options.map(s => <option key={s} value={s}>{statusText(s)}</option>)}<option value="trash">Trash</option></Field>}
      <Field label="Priority filter" kind="select" value={priority} onChange={e => choose(e.target.value)}><option value="">All priorities</option>{enums.task_priority.options.map(p => <option key={p} value={p}>{p.toUpperCase()}</option>)}</Field>
      <Field label="Domain filter" kind="select" value={domain} onChange={e => select(e.target.value)}><option value="">All domains</option>{records.domains.filter(d => !d.deleted_at).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</Field>
    </div><TaskList local={local} tasks={visible} edit={edit} empty={status==='trash' ? 'Trash is empty.' : 'No matching tasks. Add a task or change the filters.'} /></Card></>;
}

function PlannerView({title,detail}:{title:string;detail?:string}){
  const {local,current}=useContext(WorkspaceContext)!;
  const params=useSearchParams();
  const date=params.get('date')??'',find=params.get('find')??'';
  return title==='Calendar'?<Calendar key={date} date={date}/>:<Study key={find} initialQuery={find} local={local} current={current} detail={detail}/>;
}

export function Workspace({ title,detail }: { title: string;detail?:string }) {
  const { local, current, tasks, edit, appearance } = useContext(WorkspaceContext)!;
  const { workspace } = local.state;
  const zone = workspace.timezone;
  if (title==='Settings') return <SettingsPage local={local} theme={appearance} />;
  if (title==='Tasks'||title==='Inbox') return <TaskPage key={title} inbox={title==='Inbox'} />;
  if (title==='Calendar'||title==='Study'||title==='Study roadmap') return <Suspense fallback={<p role="status">Opening {title}…</p>}><PlannerView title={title} detail={detail}/></Suspense>;
  if (title==='Focus') return <Focus local={local}/>;
  if (title==='University') return <University local={local} current={current}/>;
  if (title==='Goals') return <Goals local={local}/>;
  if (title==='Projects') return <Projects local={local}/>;
  if (title==='Research'||title==='Paper details') return <Research local={local} detail={detail}/>;
  if (title==='Career') return <Career local={local}/>;
  if (title!=='Today') return <Card><PageHeader title={title} /><EmptyState>{title==='Onboarding' ? 'Your workspace is already set up.' : 'This module is unavailable.'}</EmptyState><Link href="/today">Return to Today</Link></Card>;
  const {today,blocks,minutes} = daySummary(local.state,current);
  const top = tasks.filter(t => t.top_date===today && t.status!=='archived').sort((a,b) => Number(a.top_rank)-Number(b.top_rank));
  const inbox = tasks.filter(t => t.status==='inbox');
  const due = tasks.filter(t => (t.due_date || t.due_at) && t.status!=='done' && t.status!=='archived')
    .sort((a,b) => (dueLabel(a,zone)! + (a.due_date?' 23:59':'')).localeCompare(dueLabel(b,zone)! + (b.due_date?' 23:59':'')));
  const externalDue=[...local.state.records.conference_submissions.filter(s=>!s.deleted_at&&s.status!=='submitted'&&s.status!=='accepted'&&s.status!=='rejected'&&s.status!=='withdrawn'&&(s.deadline_date||s.deadline_at)).map(s=>({id:s.id,title:`${s.venue} submission`,date:s.deadline_at?zoned(s.deadline_at,zone).toPlainDateTime().toString({smallestUnit:'minute'}).replace('T',' '):s.deadline_date!,href:'/research',taskId:s.task_id})),
    ...local.state.records.opportunities.filter(o=>!o.deleted_at&&!['rejected','closed','offer'].includes(o.stage)&&(o.deadline_date||o.deadline_at)).map(o=>({id:o.id,title:`${o.company} · ${o.role}`,date:o.deadline_at?zoned(o.deadline_at,zone).toPlainDateTime().toString({smallestUnit:'minute'}).replace('T',' '):o.deadline_date!,href:'/career',taskId:o.next_task_id}))];
  const upcoming=[...due.map(t=>({id:t.id,title:t.title,date:dueLabel(t,zone)??'',taskId:t.id,href:''})),...externalDue]
    .sort((a,b)=>(a.date+(a.date.length===10?' 23:59':'')).localeCompare(b.date+(b.date.length===10?' 23:59':''))).slice(0,5);
  const free = [1,2,3].find(n => !top.some(t => t.top_rank===n));
  const date = new Intl.DateTimeFormat(workspace.locale,{dateStyle:'full',timeZone:zone}).format(new Date(current));
  const timeline = <Card className="timeline"><SectionHeader title="Next planned events" />
    {blocks.length ? <ol>{blocks.slice(0,title==='Today'?4:blocks.length).map(b => <li key={b.id} className="teal">
      <time>{b.start_at ? zoned(b.start_at,zone).toPlainTime().toString({smallestUnit:'minute'}) : 'Day'}</time>
      <div className="block-info"><div><b>{b.title}</b><small>{b.start_date ?? zoned(b.start_at!,zone).toPlainDate().toString()} · {b.kind}</small></div></div>
    </li>)}</ol> : <EmptyState>No planned events. Calendar blocks from restored backups will appear here.</EmptyState>}
    <Link href="/settings">Edit availability <ArrowRight /></Link></Card>;
  return <><PageHeader title={title} actions={title==='Today' && <Button variant="secondary" onClick={() => edit()}><Plus />Add task</Button>}>
    <div className="date"><CalendarDays />{date}<span>{workspace.name}</span></div></PageHeader>
    <>
      <div className="summary">
        <StatCard label="Top priorities" icon={<ListChecks className="teal" />} value={`${top.length} / 3`} detail={`${top.filter(t => t.status==='done').length} completed`}>{null}</StatCard>
        <StatCard label="Inbox" icon={<Inbox className="violet" />} value={inbox.length} detail="Awaiting review">{null}</StatCard>
        <StatCard label="Available today" icon={<Clock3 className="amber" />} value={`${Math.floor(minutes/60)}h ${minutes%60}m`} detail="Remaining in your windows">{null}</StatCard>
         <StatCard label="Open deadlines" icon={<Flag className="rose" />} value={due.length+externalDue.length} detail="Including linked research and career">{null}</StatCard>
      </div>
      <div className="panels">
        <Card><SectionHeader title="Inbox"><Link href="/tasks">All tasks <ArrowRight /></Link></SectionHeader>
          <TaskList local={local} tasks={inbox.slice(0,5)} edit={edit} empty="Your inbox is clear. Add a task when you’re ready." /></Card>
        <Card className="priorities"><SectionHeader title="Top priorities" />
          <TaskList local={local} tasks={top} edit={edit} empty="Star up to three tasks to focus on today." />
          {free && <Button variant="secondary" onClick={() => edit(undefined,free)}><Plus />Add priority</Button>}</Card>
        <div className="stack">{timeline}<Scheduler compact/></div>
          <Card><SectionHeader title="Upcoming deadlines" />{upcoming.length?upcoming.map(item=>{const linked=item.taskId?tasks.find(t=>t.id===item.taskId):undefined;return <button key={`${item.href}/${item.id}`} className="deadline w-full text-left" onClick={()=>linked?edit(linked):window.location.assign(item.href)}><Flag /><b>{item.title}</b><span>{item.date}{linked&&item.href?' · Open next task':''}</span></button>;}):<EmptyState>No open deadlines.</EmptyState>}</Card>
         <Card><SectionHeader title="Study progress"><Link href="/study">Open Study <ArrowRight/></Link></SectionHeader><p>{local.state.records.study_topics.filter(t=>t.status!=='not_started'&&!t.deleted_at).length} topics in progress · {local.state.records.study_topics.filter(t=>t.status==='mastered'&&!t.deleted_at).length} independently mastered</p></Card>
        <Focus local={local} compact/>
      </div></>
  </>;
}
