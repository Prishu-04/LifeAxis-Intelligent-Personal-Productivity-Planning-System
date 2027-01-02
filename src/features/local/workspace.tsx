'use client';

import { Suspense, useContext, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Plus } from 'lucide-react';
import { WorkspaceContext } from '../../components/shell';
import { Button, Card, EmptyState, Field, PageHeader } from '../../components/ui';
import { Dashboard } from './dashboard';
import { enums } from '../../domain/enums';
import { SettingsPage } from './settings';
import { statusText, TaskList } from './tasks';
import { Calendar } from './calendar';
import { Focus } from './focus';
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
  const { local, current, appearance } = useContext(WorkspaceContext)!;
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
  return <Dashboard />;
}
