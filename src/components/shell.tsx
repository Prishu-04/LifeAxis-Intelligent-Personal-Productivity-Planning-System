'use client';

import { createContext, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { LockKeyhole } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { Bell, BookOpen, BriefcaseBusiness, CalendarDays, ChartNoAxesColumn, ChevronRight, CircleUserRound, Dumbbell, Ellipsis, FlaskConical, FolderKanban, GraduationCap, Keyboard, LayoutDashboard, ListChecks, Menu, Moon, NotebookPen, PanelLeft, Plus, Repeat2, Search, Settings, SquareCheckBig, Sun, Target, Timer, type LucideIcon } from 'lucide-react';
import { destinations, groups } from '@/features/preview/routes';
import { directory, message as errorMessage, now } from '@/features/local/service';
import { type Local, DataTools, Onboarding } from '@/features/local/settings';
import { TaskEditor } from '@/features/local/tasks';
import type { Task } from '@/domain/entities';
import type { Instant } from '@/domain/time';
import { Button, Dialog, EmptyState, Field, IconButton, Sheet, Table, Toast } from './ui';

const icons: Record<string, LucideIcon> = {
  Today: LayoutDashboard, Tasks: SquareCheckBig, Calendar: CalendarDays, Focus: Timer, Goals: Target,
  Study: BookOpen, University: GraduationCap, Research: FlaskConical, Projects: FolderKanban, Career: BriefcaseBusiness,
  Habits: Repeat2, Fitness: Dumbbell, Journal: NotebookPen, Analytics: ChartNoAxesColumn, Settings,
};
type Panel = 'Navigation' | 'Search' | 'Quick add' | 'Notifications' | 'Keyboard shortcuts';
type Shell = {
  tasks: Task[];
  local: Local;
  current: Instant;
  edit: (task?: Task, rank?: number) => void;
  open: (panel: Panel) => void;
  light: boolean;
  changeTheme: () => void;
};
export const WorkspaceContext = createContext<Shell | null>(null);

function NavItem({ name, close }: { name: string; close?: () => void }) {
  const path = usePathname();
  const href = `/${name.toLowerCase()}`;
  const Icon = icons[name] ?? ListChecks;
  const content = <><Icon /><span>{name}</span></>;
  if (!destinations.includes(name)) return <span className="nav-item" aria-disabled="true" title={`${name} unavailable`}>{content}<LockKeyhole className="unavailable" /></span>;
  return <Link className="nav-item" aria-current={path === href ? 'page' : undefined} aria-label={name} href={href} title={name} onClick={event=>{
    close?.();
    if(!navigator.onLine){event.preventDefault();window.location.assign(href);}
  }}>{content}</Link>;
}

function Navigation({ close }: { close?: () => void }) {
  return <nav aria-label="Workspace">{Object.entries(groups).map(([group, names]) =>
    <div className="nav-group" key={group}><p>{group}</p>{names.map(name => <NavItem key={name} name={name} close={close} />)}</div>)}</nav>;
}

function Brand() {
  return <Link className="brand" href="/today" aria-label="LifeAxis home">
    <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true" fill="currentColor">
      <path d="M1 29 16 4q2-3 4 0l3 5-12 20zM15 29l10-17 10 17h-8l-2-4-2.5 4z" />
    </svg><span>LifeAxis</span>
  </Link>;
}
function Sidebar({ open }: Pick<Shell, 'open'>) {
  return <aside><Brand /><Navigation /><Button variant="ghost" className="help" aria-label="Keyboard shortcuts" title="Keyboard shortcuts" onClick={() => open('Keyboard shortcuts')}><Keyboard /><span>Shortcuts</span><kbd>Alt /</kbd></Button></aside>;
}
function MobileNav({ open }: Pick<Shell, 'open'>) {
  const path = usePathname();
  return <nav className="bottom-nav" aria-label="Mobile">
    {['Today', 'Calendar', 'Tasks', 'Study'].map(name => <NavItem name={name} key={name} />)}
    <button className="nav-item" aria-current={path === '/settings' ? 'location' : undefined} onClick={() => open('Navigation')}><Ellipsis />More</button>
  </nav>;
}
function SyncIndicator() {
  const [online,set] = useState(true);
  useEffect(() => {
    const update = () => set(navigator.onLine);
    update(); window.addEventListener('online',update); window.addEventListener('offline',update);
    return () => { window.removeEventListener('online',update); window.removeEventListener('offline',update); };
  },[]);
  return <span className="sync" role="status"><i />{online ? 'Local' : 'Offline'}</span>;
}

function AppHeader({ light, changeTheme, open, collapsed, collapse }: Pick<Shell, 'light' | 'changeTheme' | 'open'> & { collapsed: boolean; collapse: () => void }) {
  return <header>
    <IconButton className="collapse-control" label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={collapse}><PanelLeft /></IconButton>
    <IconButton className="menu-control" label="Open navigation" onClick={() => open('Navigation')}><Menu /></IconButton>
    <Brand />
    <Button variant="ghost" className="search-btn" aria-label="Search workspace" onClick={() => open('Search')}><Search /><span>Search workspace</span><kbd>Ctrl K</kbd></Button>
    <SyncIndicator />
    <IconButton label={`Switch to ${light ? 'dark' : 'light'} mode`} onClick={changeTheme}>{light ? <Moon /> : <Sun />}</IconButton>
    <IconButton className="notifications" label="Notifications" onClick={() => open('Notifications')}><Bell /></IconButton>
    <Link className="profile" href="/settings" aria-label="Profile and settings"><CircleUserRound /></Link>
    <Button className="quick" onClick={() => open('Quick add')} aria-label="Quick add"><Plus /><span>Quick add</span></Button>
  </header>;
}

function Palette({ close, open, tasks }: Pick<Shell, 'open' | 'tasks'> & { close: () => void }) {
  const [query, setQuery] = useState('');
  const matches = [...destinations.map(name => ({ name, path: `/${name.toLowerCase()}` })),
    ...tasks.map(({ title }) => ({ name: title, path: '/tasks' }))]
    .filter(({ name }) => name.toLowerCase().includes(query.toLowerCase().trim()));
  return <><Field label="Pages and tasks" type="search" value={query} onChange={e => setQuery(e.target.value)} />
    {!matches.length && <EmptyState>No matches. Try another search.</EmptyState>}
    {matches.map(({ name, path }, i) => <Link className="result" key={i} href={path} onClick={close}>{name}<ChevronRight /></Link>)}
    <Button variant="ghost" onClick={() => open('Keyboard shortcuts')}><Keyboard />Keyboard shortcuts</Button></>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [light, setLight] = useState(false);
  const [local, setLocal] = useState<Local | null>();
  const [current, tick] = useState<Instant>();
  const [failure, setFailure] = useState('');
  const [undo,setUndo] = useState<{label: string; action: () => Promise<unknown>} | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null),15000);
    return () => clearTimeout(timer);
  },[undo]);
  const [draft, setDraft] = useState<{ task?: Task; rank?: number }>({});
  const [panel, open] = useState<Panel | null>(null);
  const [message, notify] = useState('');
  const close = () => { open(null); setDraft({}); };
  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | undefined;
    const fail = (e: unknown) => { if (!disposed) setFailure(errorMessage(e)); };
    directory().then(({entries,repository:repo}) => {
      if (disposed) return repo?.close();
      if (!repo) return setLocal(null);
      const subscription = repo.subscribe(state => {
        if (!disposed) setLocal({entries,repo,state,offerUndo: (label,action) => setUndo({label,action})});
      },fail);
      cleanup = () => { subscription.unsubscribe(); repo.close(); };
    }).catch(fail);
    const refresh = () => tick(now());
    refresh(); const timer = setInterval(refresh,30000); window.addEventListener('focus',refresh);
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => notify('Offline setup failed. Reload while online to retry.'));
    }
    return () => { disposed=true; cleanup?.(); clearInterval(timer); window.removeEventListener('focus',refresh); };
  },[]);
  useEffect(() => { setLight(document.documentElement.dataset.theme === 'light'); }, []);
  useEffect(() => {
    const timeout = setTimeout(() => notify(''), 3500);
    return () => clearTimeout(timeout);
  }, [message]);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (panel || e.repeat || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() !== 'k') return;
        e.preventDefault(); open('Search');
      } else if (e.altKey && e.code === 'Slash') { e.preventDefault(); open('Keyboard shortcuts'); }
      else if (e.altKey && e.code === 'KeyQ') { e.preventDefault(); open('Quick add'); }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [panel]);
  function changeTheme() {
    const next = light ? 'dark' : 'light';
    setLight(!light);
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('lifeaxis.theme', next); }
    catch { notify('Theme changed for this tab only. Device storage is unavailable.'); }
  }
  if (failure) return <main className="stack onboard"><h1>Workspace unavailable</h1><p role="alert">{failure}</p><Button onClick={() => location.reload()}>Retry opening workspace</Button><DataTools /></main>;
  if (local === undefined || !current) return <main role="status">Opening LifeAxis…</main>;
  if (!local) return <><Onboarding theme={<IconButton label="Change theme" onClick={changeTheme}>{light ? <Moon /> : <Sun />}</IconButton>} /><Toast message={message} /></>;
  const tasks = local.state.records.tasks.filter(t => !t.deleted_at);
  function edit(task?: Task,rank?: number) { setDraft({task,rank}); open('Quick add'); }
  return <WorkspaceContext.Provider value={{ tasks, local, current, edit, open, light, changeTheme }}>
    <a className="skip" href="#main">Skip to content</a>
    <div className={`shell ${collapsed ? 'compact' : ''}`}>
      <Sidebar open={open} />
      <div className="min-w-0"><AppHeader light={light} changeTheme={changeTheme} open={open} collapsed={collapsed} collapse={() => setCollapsed(!collapsed)} />
        <main id="main" tabIndex={-1}>{children}</main></div>
      <MobileNav open={open} />
    </div>
    {panel === 'Navigation' ? <Sheet title="Navigation" close={close}><Navigation close={close} />
      <Button variant="ghost" onClick={() => open('Notifications')}><Bell />Notifications</Button></Sheet>
      : panel === 'Quick add' ? <TaskEditor local={local} {...draft} close={close} /> : panel && <Dialog title={panel} close={close}>
        {panel === 'Search' && <Palette open={open} close={close} tasks={tasks} />}
        {panel === 'Notifications' && <EmptyState>No notifications.</EmptyState>}
        {panel === 'Keyboard shortcuts' && <Table caption="Workspace shortcuts" columns={['Action', 'Keys']}>
          <tr><td>Search</td><td>Ctrl / ⌘ + K</td></tr><tr><td>Quick add</td><td>Alt + Q</td></tr><tr><td>Shortcuts</td><td>Alt + /</td></tr><tr><td>Close dialog</td><td>Esc</td></tr>
        </Table>}
      </Dialog>}
    {undo && <div className="undo-bar" role="status">{undo.label}<Button variant="ghost" onClick={async () => {
      setUndo(null);
      try { await undo.action(); } catch (e) { notify(errorMessage(e)); }
    }}>Undo</Button></div>}
    <Toast message={message} />
  </WorkspaceContext.Provider>;
}
