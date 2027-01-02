'use client';

import { useState } from 'react';
import { SyncPanel } from './sync-panel';
import {Connections} from './connections';
import { ArrowRight, Database, Download, Plus, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { Button, Card, Field, IconButton, PageHeader } from '../../components/ui';
import { archiveLimit, previewRestore, type Backup, type Snapshot } from '../../domain/archive';
import { enums } from '../../domain/enums';
import { activate, backup, columns, createWorkspace, initialWorkspace, message, newId, restore, type Entry } from './service';
import type { LocalRepository, State } from '../../lib/repository';

export type Local = { repo: LocalRepository; state: State; entries: Entry[];
  offerUndo: (label: string, action: () => Promise<unknown>) => void };
const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const warning = 'Data stays in this browser profile. Clearing site data or browser storage eviction can erase it. Export a private backup regularly.';

export function DataTools({ local }: { local?: Local }) {
  const [preview, setPreview] = useState<{ json: string; data: Backup }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(action: () => Promise<void>) {
    setError(''); setBusy(true);
    try { await action(); } catch (e) { setError(message(e)); } finally { setBusy(false); }
  }
  return <div className="stack">
    {local && <>
      <h2>Data & recovery</h2><p>{local?.state.sync?'Unsynced changes are stored in this browser. Export a private backup regularly.':warning} Backups include trash and are unencrypted.</p>
      <Button disabled={busy} variant="secondary" onClick={() => run(async () => {
        const json = await backup(local.repo);
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([json],{type:'application/json'}));
        link.download = `lifeaxis-${new Date().toISOString().slice(0,10)}.json`;
        link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      })}><Download />Export JSON</Button>
      {local.entries.length > 1 && <Field label="Switch workspace" kind="select" disabled={busy} value={local.state.workspace.id}
        onChange={e => {
          const target = local.entries.find(entry => entry.id === e.target.value);
          if (target) void run(async () => { await activate(target); location.assign('/today'); });
        }}>{local.entries.map(entry => <option key={entry.id} value={entry.id}>{entry.name} · {entry.id.slice(0,6)}</option>)}</Field>}
    </>}
    <details><summary><Upload />Import a LifeAxis backup</summary>
      <Field label="JSON backup (up to 20 MiB)" type="file" accept=".json,application/json" disabled={busy} onChange={e => {
        const file = e.target.files?.[0]; setPreview(undefined);
        if (file) void run(async () => {
          if (file.size > archiveLimit) throw Error('Backup exceeds 20 MiB.');
          const json = await file.text();
          setPreview({ json, data: await previewRestore(json) });
        });
      }} />
      {preview && <div className="stack notice"><b>Restore preview · {preview.data.workspace.name}</b>
        <small>Checksum verified · {preview.data.exportedAt} · {preview.data.records.focus_sessions.length} sessions · {preview.data.records.recurrence_rules.length} series</small>
        <p>{preview.data.records.tasks.filter(t => !t.deleted_at).length} tasks · {preview.data.records.tasks.filter(t => t.deleted_at).length} in trash · {preview.data.records.domains.length} domains · {preview.data.records.availability_windows.length} windows · {preview.data.records.calendar_blocks.length} blocks</p>
        {local?.entries.some(e => e.id === preview.data.workspace.id) && <p>This workspace already exists on this device.</p>}
        <p>A separate copy will open. Existing workspaces remain unchanged and available in Settings.</p>
        <Button loading={busy} onClick={() => run(async () => { await restore(preview.json); location.assign('/today'); })}>Restore as new workspace</Button>
        <Button disabled={busy} variant="ghost" onClick={() => setPreview(undefined)}>Cancel restore</Button>
      </div>}
    </details>
    {busy && <p role="status">Processing locally…</p>}{error && <p role="alert">{error}</p>}
  </div>;
}

function Preferences({ local }: { local?: Local }) {
  const [source] = useState(() => local?.state ?? initialWorkspace());
  const [workspace, set] = useState(source.workspace);
  const [revision, setRevision] = useState(local?.state.revisions[source.workspace.id] ?? 0);
  const [windows, setWindows] = useState(() => source.records.availability_windows.filter(w => !w.deleted_at));
  const [domains, setDomains] = useState(() => source.records.domains.filter(d => !d.deleted_at));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const settings = workspace.settings;
  const update = (patch: Partial<typeof settings>) => set({...workspace,settings:{...settings,...patch}});
  const windowPatch = (index: number, patch: Partial<typeof windows[number]>) => setWindows(windows.map((w,i) => i===index ? {...w,...patch} : w));
  async function save() {
    setError(''); setBusy(true);
    try {
      if (local) {
        await local.repo.configure(workspace,revision,windows,domains);
        setRevision(revision+1);
        await activate(workspace,false);
        setSaved(true);
      } else {
        const snapshot: Snapshot = {workspace,records:{...source.records,availability_windows:windows,domains}};
        await createWorkspace(snapshot);
        location.assign('/today');
      }
    } catch (e) { setError(message(e)); } finally { setBusy(false); }
  }
  return <form className="stack" onClick={() => setSaved(false)} onChange={() => setSaved(false)} onSubmit={e => { e.preventDefault(); void save(); }}>
    <Field label="Workspace name" required maxLength={200} value={workspace.name} onChange={e => set({...workspace,name:e.target.value})} />
    <div className="pair">
      <Field label="Time zone" required list="zones" value={workspace.timezone} onChange={e => set({...workspace,timezone:e.target.value})} />
      <datalist id="zones">{['UTC','Asia/Kolkata',...Intl.supportedValuesOf('timeZone')].map((z,i) => <option value={z} key={i} />)}</datalist>
      <Field label="Week starts" kind="select" value={workspace.week_start} onChange={e => set({...workspace,week_start:Number(e.target.value)})}>{days.map((day,i) => <option key={day} value={i+1}>{day}</option>)}</Field>
    </div>
    <details open={!!local}><summary>Planning preferences</summary><div className="stack">
      <div className="pair"><Field label="Locale" required value={workspace.locale} onChange={e => set({...workspace,locale:e.target.value})} />
        <Field label="Currency" readOnly value={workspace.currency} /></div>
      <div className="pair"><Field label="Day starts" type="time" required value={settings.daily_start} onChange={e => update({daily_start:e.target.value})} />
        <Field label="Day ends" type="time" required value={settings.daily_end} onChange={e => update({daily_end:e.target.value})} /></div>
      <div className="pair"><Field label="Buffer (minutes)" type="number" min={0} max={120} required value={settings.buffer_min} onChange={e => update({buffer_min:Number(e.target.value)})} />
        <Field label="Planner mode" kind="select" value={settings.mode} onChange={e => update({mode:enums.planner_mode.parse(e.target.value)})}>{enums.planner_mode.options.map(mode => <option key={mode}>{mode}</option>)}</Field></div>
      <small>Mode is saved for later planning. Day bounds limit the availability below.</small>
    </div></details>
    <details><summary>Availability & protected time</summary>
      {windows.map((w,i) => <fieldset className="stack notice" key={w.id}>
        <Field label="Window label" required value={w.label} onChange={e => windowPatch(i,{label:e.target.value})} />
        <div className="pair"><Field label="From" required type="time" value={w.start_local} onChange={e => windowPatch(i,{start_local:e.target.value})} />
          <Field label="Until" required type="time" value={w.end_local} onChange={e => windowPatch(i,{end_local:e.target.value})} /></div>
        <div className="days">{days.map((day,d) => <button type="button" key={day} aria-label={day} aria-pressed={w.weekdays.includes(d+1)} onClick={() => windowPatch(i,{weekdays:w.weekdays.includes(d+1) ? w.weekdays.filter(n => n!==d+1) : [...w.weekdays,d+1]})}>{day.slice(0,2)}</button>)}</div>
        <label><input type="checkbox" checked={w.is_protected} onChange={e => windowPatch(i,{is_protected:e.target.checked})} /> Protected rest</label>
        <Button variant="ghost" onClick={() => setWindows(windows.filter(r => r!==w))}>Remove window</Button>
      </fieldset>)}
      <Button variant="secondary" onClick={() => setWindows([...windows,{...columns(workspace.id),label:'Rest',weekdays:[1,2,3,4,5,6,7],start_date:null,end_date:null,start_local:'12:00',end_local:'13:00',is_protected:true}])}><Plus />Add window</Button>
    </details>
    <details><summary>Domains</summary>{domains.map((d,i) => <div key={d.id} className="inline-row">
      <Field label={`Domain ${i+1}`} value={d.name} required onChange={e => setDomains(domains.map(item => item===d ? {...item,name:e.target.value} : item))} />
      <IconButton label={`Remove ${d.name}`} onClick={() => setDomains(domains.filter(item => item!==d))}><Trash2 /></IconButton>
    </div>)}<Button variant="secondary" onClick={() => setDomains([...domains,{...columns(workspace.id),slug:newId(),color:'#2DD4BF',name:'',active:true,sort_order:domains.length}])}><Plus />Add domain</Button></details>
    {error && <p role="alert">{error}</p>}{saved && <p role="status">Settings saved on this device.</p>}
    <Button type="submit" loading={busy}>{busy ? 'Saving…' : local ? 'Save settings' : 'Create workspace'}<ArrowRight /></Button>
  </form>;
}

export function Onboarding({ theme, brand }: { theme: React.ReactNode; brand: React.ReactNode }) {
  return <main className="onboard"><div className="welcome-title"><div className="brand">{brand}</div>{theme}</div>
    <Card><div className="local-mark"><Database /> Local workspace</div><h1>Set up your workspace</h1>
      <p>Start with an empty planner. No account needed.</p>
      <Preferences /><DataTools />
      <div className="privacy"><ShieldCheck /><small>{warning}</small></div>
    </Card></main>;
}

export function SettingsPage({ local, theme }: { local: Local; theme: React.ReactNode }) {
  return <><PageHeader title="Settings" /><div className="panels prefs">
    <Card><h2>Workspace</h2><Preferences local={local} key={local.state.workspace.id} /></Card>
    <div className="stack"><Card className="stack"><h2>Appearance</h2>{theme}</Card><Card><DataTools local={local} /></Card>
      <Card className="stack"><h2 id="connect" tabIndex={-1}>Connect</h2><Connections local={local} key={local.state.workspace.id}/><h3>Workspace sync</h3><SyncPanel local={local} key={`sync-${local.state.workspace.id}`}/></Card></div>
  </div></>;
}
