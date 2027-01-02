'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { Bell, ChevronRight, Keyboard, Menu, Moon, PanelLeft, Plus, Search, Sun } from 'lucide-react';
import { destinations } from '@/features/preview/routes';
import { Brand, Breadcrumb, MobileNav, NavigationSheet, RouteLink, Sidebar, type NavPanel } from './navigation';
import { directory, message as errorMessage, now } from '@/features/local/service';
import { type Local, DataTools, Onboarding } from '@/features/local/settings';
import { TaskEditor } from '@/features/local/tasks';
import type { Task } from '@/domain/entities';
import type { Instant } from '@/domain/time';
import { Button, Dialog, EmptyState, ErrorState, Field, IconButton, Skeleton, Table, Toast, Wordmark } from './ui';

type Panel = NavPanel | 'Search' | 'Quick add';
type Shell = {
  tasks: Task[];
  local: Local;
  current: Instant;
  edit: (task?: Task, rank?: number) => void;
  open: (panel: Panel) => void;
  light: boolean;
  changeTheme: () => void;
  appearance: ReactNode;
};
export const WorkspaceContext = createContext<Shell | null>(null);

function SyncIndicator() {
  const sync=useContext(WorkspaceContext)?.local.state.sync;
  const [online,set] = useState(true);
  useEffect(() => {
    const update = () => set(navigator.onLine);
    update(); window.addEventListener('online',update); window.addEventListener('offline',update);
    return () => { window.removeEventListener('online',update); window.removeEventListener('offline',update); };
  },[]);
  const label=!sync?'Local':sync.paused?'Paused':sync.conflicts.length?'Conflict':sync.pending?'Pending':'Manual';
  return <span className="sync" role="status"><i />{online ? label : 'Offline'}</span>;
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
    <Button className="quick" onClick={() => open('Quick add')} aria-label="Quick add"><Plus /><span>Quick add</span></Button>
  </header>;
}

function Palette({ close, open, tasks, edit }: Pick<Shell, 'open' | 'tasks' | 'edit'> & { close: () => void }) {
  const [query, setQuery] = useState('');
  const term=query.toLowerCase().trim();
  const pages=destinations.filter(name=>(name==='Today'?'Home Today':name).toLowerCase().includes(term));
  const commands=(['Quick add','Planner','Workspaces','Insights','Connect','Notifications','Keyboard shortcuts'] as const).filter(name=>name.toLowerCase().includes(term));
  const matches=term?tasks.filter(task=>task.title.toLowerCase().includes(term)):[];
  return <div onKeyDown={event=>{
    if(event.nativeEvent.isComposing) return;
    const items=Array.from(event.currentTarget.querySelectorAll<HTMLElement>('input,.result'));
    const index=items.findIndex(item=>item===document.activeElement);
    if(event.key==='ArrowDown'||event.key==='ArrowUp') {
      event.preventDefault();items[(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus();
    } else if(event.key==='Enter' && index===0 && term) {event.preventDefault();items[1]?.click();}
  }}><Field label="Pages and tasks" type="search" value={query} onChange={e => setQuery(e.target.value)} />
    {!pages.length && !commands.length && !matches.length && <EmptyState>No matches. Try another search.</EmptyState>}
    {pages.map(name=><RouteLink className="result" key={name} href={`/${name.toLowerCase()}`} onClick={close}>{name==='Today'?'Home · Today':name}<ChevronRight/></RouteLink>)}
    {commands.map(name=><button className="result" key={name} onClick={()=>open(name)}>{name}<Keyboard/></button>)}
    {matches.slice(0,25).map(task=><button className="result" key={task.id} onClick={()=>edit(task)}>{task.title}<small>Task</small></button>)}
    {matches.length>25 && <small role="status">Showing 25 of {matches.length} tasks. Refine your search for more specific results.</small>}
  </div>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [light, setLight] = useState(false);
  const [preference, setPreference] = useState('system');
  const [reduced, setReduced] = useState(false);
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
  useEffect(() => {
    const root = document.documentElement.dataset;
    const media = matchMedia('(prefers-color-scheme: dark)');
    function sync() {
      if (root.preference === 'system') root.theme = media.matches ? 'dark' : 'light';
      setLight(root.theme === 'light');
      setPreference(root.preference ?? 'system');
      setReduced(root.motion === 'reduce');
    }
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  useEffect(() => {
    const timeout = setTimeout(() => notify(''), 3500);
    return () => clearTimeout(timeout);
  }, [message]);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (panel || document.querySelector('dialog[open]') || e.repeat || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() !== 'k') return;
        e.preventDefault(); open('Search');
      } else if (e.altKey && e.code === 'Slash') { e.preventDefault(); open('Keyboard shortcuts'); }
      else if (e.altKey && e.code === 'KeyQ') { e.preventDefault(); open('Quick add'); }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [panel]);
  function saveAppearance(key: 'theme' | 'motion', value: string) {
    const root = document.documentElement.dataset;
    if (key === 'theme') {
      root.preference = value;
      root.theme = value === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : value;
      setPreference(value);
      setLight(root.theme === 'light');
    } else {
      root.motion = value;
      setReduced(value === 'reduce');
    }
    try { localStorage.setItem(`lifeaxis.${key}`, value); }
    catch { notify('Appearance changed for this tab only. Device storage is unavailable.'); }
  }
  const changeTheme = () => saveAppearance('theme', light ? 'dark' : 'light');
  const appearance = <><Field kind="select" label="Theme on this device" value={preference} onChange={e => saveAppearance('theme', e.target.value)}>
    <option value="system">Use system setting</option><option value="light">Light</option><option value="dark">Dark</option>
  </Field><label className="inline-row min-h-11"><input type="checkbox" checked={reduced} onChange={e => saveAppearance('motion', e.target.checked ? 'reduce' : 'system')} />Always reduce motion</label>
  <small>Your device’s reduced motion setting also applies.</small></>;
  if (failure) return <main className="stack onboard"><h1>Workspace unavailable</h1><ErrorState retry={() => location.reload()}>{failure}</ErrorState><DataTools /></main>;
  if (local === undefined || !current) return <main><Skeleton label="Opening LifeAxis…" /></main>;
  if (!local) return <><Onboarding brand={<Wordmark />} theme={<IconButton label="Change theme" onClick={changeTheme}>{light ? <Moon /> : <Sun />}</IconButton>} /><Toast message={message} /></>;
  const tasks = local.state.records.tasks.filter(t => !t.deleted_at);
  function edit(task?: Task,rank?: number) { setDraft({task,rank}); open('Quick add'); }
  return <WorkspaceContext.Provider value={{ tasks, local, current, edit, open, light, changeTheme, appearance }}>
    <a className="skip" href="#main">Skip to content</a>
    <div className={`shell ${collapsed ? 'compact' : ''}`}>
      <Sidebar open={open} local={local} />
      <div className="min-w-0"><AppHeader light={light} changeTheme={changeTheme} open={open} collapsed={collapsed} collapse={() => setCollapsed(!collapsed)} />
        <main id="main" tabIndex={-1}><div className="route-view" key={path}><Breadcrumb/>{children}</div></main></div>
      <MobileNav open={open} />
    </div>
    {panel === 'Quick add' ? <TaskEditor local={local} {...draft} close={close} /> :
      panel==='Search'||panel==='Notifications'||panel==='Keyboard shortcuts' ? <Dialog title={panel} close={close} key={panel}>
        {panel === 'Search' && <Palette open={open} close={close} tasks={tasks} edit={edit} />}
        {panel === 'Notifications' && <EmptyState>Push notifications are unavailable. Check Home for upcoming deadlines.</EmptyState>}
        {panel === 'Keyboard shortcuts' && <Table caption="Workspace shortcuts" columns={['Action', 'Keys']}>
          <tr><td>Search</td><td>Ctrl / ⌘ + K</td></tr><tr><td>Quick add</td><td>Alt + Q</td></tr><tr><td>Shortcuts</td><td>Alt + /</td></tr><tr><td>Close dialog</td><td>Esc</td></tr>
        </Table>}
      </Dialog> : panel && <NavigationSheet key={panel} panel={panel} local={local} open={open} close={close}/>}
    {undo && <div className="undo-bar" role="status">{undo.label}<Button variant="ghost" onClick={async () => {
      setUndo(null);
      try { await undo.action(); } catch (e) { notify(errorMessage(e)); }
    }}>Undo</Button></div>}
    <Toast message={message} />
  </WorkspaceContext.Provider>;
}
