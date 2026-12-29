'use client';

import { useContext, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BatteryMedium, BookOpen, CalendarDays, Check, ChevronRight, Clock3, CodeXml, Coffee, FileText, Flag, GraduationCap, ListChecks, LockKeyhole, Moon, PenLine, Plus, Sparkles, Sun, Timer } from 'lucide-react';
import { PreviewContext } from '@/components/shell';
import { Button, Card, Dialog, EmptyState, PageHeader, Progress, SectionHeader, StatCard } from '@/components/ui';
import { blocks, deadlines, roadmaps } from './sample';

function Summary({ done }: { done: number }) {
  return <div className="summary">
    <StatCard label="Top priorities" icon={<ListChecks className="teal" />} value={<>{done}<span> / 3</span></>} detail="Completed today">
      <svg viewBox="0 0 44 44" className="art teal" aria-hidden="true"><circle cx="22" cy="22" r="18" fill="none" stroke="var(--color-border)" strokeWidth="4" />
        <circle cx="22" cy="22" r="18" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" transform="rotate(-90 22 22)" pathLength="3" strokeDasharray={`${done} 3`} /></svg>
    </StatCard>
    <StatCard label="Focus time" icon={<Timer className="violet" />} value="1h 20m" detail="of 3h planned">
      <div className="art bars violet" aria-hidden="true">{[12, 21, 17, 34, 26, 42, 31].map(n => <i key={n} style={{ height: n }} />)}</div>
    </StatCard>
    <StatCard label="Energy" icon={<BatteryMedium className="amber" />} value="Normal" detail="Today’s check-in">
      <div className="art energy amber" aria-hidden="true"><i /><i /><i /></div>
    </StatCard>
    <StatCard label="Next deadline" icon={<Flag className="rose" />} value="5:00 PM" detail="Lab report today">
      <CalendarDays className="art rose" aria-hidden="true" />
    </StatCard>
  </div>;
}

function Timeline({ overview }: { overview?: boolean }) {
  const icons = [GraduationCap, BookOpen, PenLine, Coffee, CodeXml];
  return <Card className="timeline"><SectionHeader title="Today’s timeline">{overview && <Link href="/calendar">Calendar <ArrowRight /></Link>}</SectionHeader>
    <ol>{blocks.map(([start, name, range, kind, tone], index) => {
      const Icon = icons[index] ?? Clock3;
      return <li className={tone} key={start}><time>{start}</time><div className="block-info">
        <Icon /><div><b>{name}</b><small>{range}</small></div><span>{kind !== 'Flexible' && <LockKeyhole />}{kind}</span>
      </div></li>;
    })}</ol></Card>;
}

function Tasks({ overview }: { overview?: boolean }) {
  const { tasks, toggle, open } = useContext(PreviewContext)!;
  const items = overview ? tasks.slice(0, 3) : tasks;
  const count = items.filter(item => item.done).length;
  return <Card className="priorities"><SectionHeader title={overview ? 'Top priorities' : 'Preview tasks'}>
    {overview && <Link href="/tasks">All tasks <ArrowRight /></Link>}</SectionHeader>
    <div className="completion"><span>{count} of {items.length} complete</span><Progress label="Completed tasks" value={count} total={items.length} /></div>
    {items.map(({ title, done, tag, tone, time }, i) => <label className="task" key={i}>
      <input type="checkbox" aria-label={title} checked={done} onChange={() => toggle(i)} /><Check />
      <span><b>{title}</b><small><span className={tone}>{tag}</span>{time && <><Clock3 />{time}</>}</small></span>
    </label>)}
    <Button variant="secondary" onClick={() => open('Quick add')}><Plus />Add task</Button>
  </Card>;
}

function Roadmaps({ overview }: { overview?: boolean }) {
  return <Card><SectionHeader title="Study roadmaps">{overview && <Link href="/study">View study <ArrowRight /></Link>}</SectionHeader>
    {roadmaps.map(([label, value, total, tone]) => <div key={label} className={`roadmap ${tone}`}>
      <div><b>{label}</b><small>{value} / {total} mastered</small></div><Progress label={label} value={value} total={total} />
    </div>)}
  </Card>;
}

function Deadlines() {
  return <Card><SectionHeader title="Upcoming deadlines" />
    {deadlines.map(([name, tag, date, tone]) => <div key={name} className={`deadline ${tone}`}>
      <FileText /><div><b>{name}</b><small>{tag}</small></div><span>{date}</span></div>)}
  </Card>;
}

export function Workspace({ title }: { title: string }) {
  const { tasks, light, changeTheme, open } = useContext(PreviewContext)!;
  const [plan, showPlan] = useState(false);
  const today = title === 'Today';
  const settings = title === 'Settings';
  const available = ['Today', 'Tasks', 'Study', 'Calendar'].includes(title);
  return <>
    <PageHeader title={title} actions={today && <Button variant="secondary" onClick={() => showPlan(true)}><Sparkles />View plan</Button>}>
      {available && <div className="date"><CalendarDays />Friday, 1 January 2027 <span>Sample data</span></div>}
    </PageHeader>
    {today && <>
      <Summary done={tasks.slice(0, 3).filter(task => task.done).length} />
      <div className="panels"><Timeline overview /><Tasks overview /><Roadmaps overview /><Deadlines /></div>
      {plan && <Dialog title="Sample day plan" close={() => showPlan(false)}><p>Preview only. No schedule will be saved.</p>
        {blocks.map(([, name, range, kind]) => <div className="plan-row" key={name}><b>{name}</b><small>{range} · {kind}</small></div>)}
      </Dialog>}
    </>}
    {title === 'Tasks' && <Tasks />}
    {title === 'Calendar' && <Timeline />}
    {title === 'Study' && <Roadmaps />}
    {settings && <Card className="settings"><h2>Local profile</h2><p>No account connected. Only your theme is saved on this device.</p>
      <Button variant="secondary" onClick={changeTheme}>{light ? <Moon /> : <Sun />}Switch to {light ? 'dark' : 'light'} mode</Button>
      <Button variant="ghost" onClick={() => open('Keyboard shortcuts')}>Keyboard shortcuts <ChevronRight /></Button></Card>}
    {!settings && !available && <Card><EmptyState>This page is unavailable in the preview.</EmptyState><Link href="/today">Return to Today</Link></Card>}
  </>;
}
