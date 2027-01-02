import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ComponentProps } from 'react';
import { Bell, BookOpen, BriefcaseBusiness, CalendarDays, ChartNoAxesColumn, ChevronRight, ChevronsUpDown, Ellipsis, FlaskConical, FolderKanban, GraduationCap, House, Inbox, Keyboard, Layers, ListChecks, Plug, Settings, SquareCheckBig, Target, Timer } from 'lucide-react';
import { groups, sectionFor, type Destination } from '@/features/preview/routes';
import { activate, message } from '@/features/local/service';
import type { Local } from '@/features/local/settings';
import { Button, Sheet, Wordmark } from './ui';

const icons = {
  Today: House, Inbox, Tasks: SquareCheckBig, Calendar: CalendarDays, Focus: Timer, Goals: Target,
  Planning: ListChecks, Study: BookOpen, University: GraduationCap, Research: FlaskConical,
  Projects: FolderKanban, Career: BriefcaseBusiness, Settings,
};
const panels = {Planner: CalendarDays, Workspaces: Layers, Insights: ChartNoAxesColumn, Connect: Plug,
  Navigation: Ellipsis, Notifications: Bell, 'Keyboard shortcuts': Keyboard, 'Local workspaces': ChevronsUpDown};
export type NavPanel = keyof typeof panels;
type Props = {open: (panel: NavPanel) => void; local: Local};

export function RouteLink({href, onClick, ...props}: ComponentProps<typeof Link> & {href:string}) {
  return <Link {...props} href={href} onClick={event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    onClick?.(event);
    if (!navigator.onLine) { event.preventDefault(); location.assign(href); }
  }} />;
}

export function Brand() {
  return <RouteLink className="brand" href="/today" aria-label="LifeAxis home"><Wordmark /></RouteLink>;
}

function DestinationLink({name,close,label}: {name:Destination;close?:()=>void;label?:string}) {
  const path = usePathname();
  const href = `/${name.toLowerCase()}`;
  const Icon = icons[name];
  const text = label ?? (name === 'Today' ? 'Home' : name);
  return <RouteLink className="nav-item" aria-current={path===href?'page':path.startsWith(`${href}/`)?'location':undefined}
    aria-label={text} title={text} href={href} onClick={close}><Icon /><span>{text}</span></RouteLink>;
}

function Trigger({name,open,label=name}:Pick<Props,'open'> & {name:NavPanel;label?:string}) {
  const Icon = panels[name];
  const section = sectionFor(usePathname());
  const active = section === name || (name==='Navigation' && section==='Settings');
  return <button type="button" className="nav-item" aria-haspopup="dialog" aria-label={label} title={label}
    aria-current={active?'location':undefined} onClick={()=>open(name)}>
    <Icon /><span>{label}</span>{(name==='Planner'||name==='Workspaces') && <ChevronRight className="branch" />}
  </button>;
}

function Primary({open}:Pick<Props,'open'>) {
  return <><DestinationLink name="Today"/><Trigger name="Planner" open={open}/><DestinationLink name="Inbox"/><Trigger name="Workspaces" open={open}/></>;
}

function Switcher({local,open}:Props) {
  if (local.entries.length<2) return null;
  return <Trigger name="Local workspaces" label={`Switch: ${local.state.workspace.name}`} open={open}/>;
}

export function Sidebar(props:Props) {
  return <aside><Brand/><Switcher {...props}/><nav aria-label="Workspace" className="nav-group">
    <Primary open={props.open}/><Trigger name="Insights" open={props.open}/><Trigger name="Connect" open={props.open}/>
    <DestinationLink name="Settings"/></nav>
    <Button variant="ghost" className="help" aria-label="Keyboard shortcuts" title="Keyboard shortcuts" onClick={() => props.open('Keyboard shortcuts')}><Keyboard /><span>Shortcuts</span><kbd>Alt /</kbd></Button></aside>;
}

export function MobileNav({open}:Pick<Props,'open'>) {
  return <nav className="bottom-nav" aria-label="Mobile"><Primary open={open}/><Trigger name="Navigation" label="More" open={open}/></nav>;
}

function LocalPicker({local}:Pick<Props,'local'>) {
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  return <div className="stack">{local.entries.map(entry=><Button key={entry.id} variant="secondary" className="workspace-choice"
    disabled={busy || entry.id===local.state.workspace.id} onClick={async()=>{
      setBusy(true);
      try { await activate(entry); location.assign('/today'); }
      catch(e) {setError(message(e));setBusy(false);}
    }}>{entry.name} · {entry.id.slice(0,6)}{entry.id===local.state.workspace.id?' (current)':''}</Button>)}
    {error && <p role="alert">{error}</p>}</div>;
}

export function NavigationSheet({panel,close,...props}:Props & {panel:Exclude<NavPanel,'Keyboard shortcuts'|'Notifications'>;close:()=>void}) {
  const all = panel==='Navigation';
  return <Sheet title={panel} close={close}>
    {panel==='Local workspaces'?<LocalPicker local={props.local}/>:<nav aria-label="Destinations" className="nav-group">
      {all && <><DestinationLink name="Today" close={close}/><DestinationLink name="Inbox" close={close}/></>}
      {(panel==='Workspaces'||all) && <Switcher {...props}/>}
      {Object.entries(groups).map(([group,names])=>(all||panel===group) && <div key={group}>
        {all && <p>{group}</p>}{names.map(name=><DestinationLink key={name} name={name} close={close}/>)}
      </div>)}
      {all && <><Trigger name="Insights" open={props.open}/><Trigger name="Connect" open={props.open}/>
        <DestinationLink name="Settings" close={close}/><Trigger name="Notifications" open={props.open}/><Trigger name="Keyboard shortcuts" open={props.open}/></>}
      {panel==='Insights' && <><DestinationLink name="Focus" label="Focus history" close={close}/>
        <DestinationLink name="Study" label="Study progress" close={close}/><DestinationLink name="Goals" label="Goal check-ins" close={close}/></>}
      {panel==='Connect' && <><div className="notice">External integrations are unavailable. Manage optional workspace sync in Settings.</div>
        <DestinationLink name="Settings" label="Settings and data recovery" close={close}/></>}
    </nav>}
  </Sheet>;
}

export function Breadcrumb() {
  const [,root,detail]=usePathname().split('/');
  if (!detail || (root!=='research' && root!=='study')) return null;
  return <nav aria-label="Breadcrumb" className="inline-row"><RouteLink className="nav-item" href={`/${root}`}>{root==='research'?'Research':'Study'}</RouteLink>
    <ChevronRight/><span aria-current="page">{root==='research'?'Paper':'Roadmap'}</span></nav>;
}
