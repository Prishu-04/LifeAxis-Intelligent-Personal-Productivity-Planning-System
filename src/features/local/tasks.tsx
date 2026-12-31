'use client';

import { useState } from 'react';
import { Check, Plus, Star, Trash2, Undo2, X } from 'lucide-react';
import { Button, Dialog, Field, IconButton, EmptyState } from '../../components/ui';
import { enums } from '../../domain/enums';
import { type Task, type TaskFields } from '../../domain/entities';
import { uuid } from '../../domain/ids';
import { blankTask, dateAt, deadline, parseQuickAdd, zoned } from '../../domain/planner';
import { Temporal } from '@js-temporal/polyfill';
import { instant } from '../../domain/time';
import { editable, message, newId, now, writeTask } from './service';
import type { Local } from './settings';
import type { State } from '../../lib/repository';

export const statusText = (status: string) => status.replace('_',' ');
export function dueLabel(task: Task, zone: string) {
  return task.due_at ? zoned(task.due_at,zone).toPlainDateTime().toString({ smallestUnit:'minute' }).replace('T',' ') : task.due_date;
}

function QuickAdd({ review }: { review: (text: string) => void }) {
  const [text,set] = useState('');
  const [invalid, mark] = useState(false);
  return <form className="stack" onSubmit={e => { e.preventDefault(); if (text.trim()) review(text); else mark(true); }}>
    <Field label="Task title" placeholder="Review notes tomorrow for 30 min" value={text} maxLength={240}
      onChange={e => { set(e.target.value); mark(false); }} error={invalid ? 'Enter a task title.' : undefined} />
    <small>Try today, tomorrow or YYYY-MM-DD and a duration. Review before saving.</small>
    <Button variant="secondary" onClick={() => review('')}>Use full form</Button>
    <Button type="submit">Review draft</Button>
  </form>;
}

export function TaskEditor({ local, task, close, rank }: { local: Local; task?: Task; close: () => void; rank?: number }) {
  const source = local.state;
  const zone = source.workspace.timezone;
  const today = dateAt(now(),zone);
  const [draft,set] = useState<TaskFields | null>(() => task ? editable(task) : null);
  const [warnings,warn] = useState<string[]>([]);
  const [date, setDate] = useState<string>(() => task?.due_at ? dateAt(task.due_at,zone) : task?.due_date ?? '');
  const [time,setTime] = useState(() => task?.due_at ? zoned(task.due_at,zone).toPlainTime().toString({ smallestUnit:'minute' }) : '');
  const [tags,setTags] = useState(task?.tags.join(', ') ?? '');
  const [busy,wait] = useState(false);
  const [error,fail] = useState('');
  if (!draft) return <Dialog title="Quick add" close={close}><QuickAdd review={text => {
    const parsed = text ? parseQuickAdd(text,today) : {draft:blankTask(),ambiguous:[]};
    warn(parsed.ambiguous); setDate(parsed.draft.due_date ?? '');
    set(rank ? {...parsed.draft,top_rank:rank,top_date:today} : parsed.draft);
  }} /></Dialog>;
  const patch = (fields: Partial<TaskFields>) => set({...draft,...fields});
  const occupied = source.records.tasks.filter(t => !t.deleted_at && t.id !== task?.id && t.top_date === today && t.status !== 'archived');
  return <Dialog title={task ? 'Edit task' : 'Review task'} close={() => { if (!busy) close(); }}>
    <form className="stack" onSubmit={async e => {
      e.preventDefault(); wait(true); fail('');
      try {
        const unchangedTime = draft.due_at && dateAt(draft.due_at,zone)===date && zoned(draft.due_at,zone).toPlainTime().toString({smallestUnit:'minute'})===time;
        const fields = { ...draft, ...(unchangedTime ? {} : deadline(date,time,zone)), tags:tags.split(',').map(t => t.trim()).filter(Boolean),
          completed_at:draft.status==='done' ? draft.completed_at ?? now() : null };
        if(task?.due_date&&task.due_date!==date&&task.earliest_at&&source.records.import_keys.some(k=>k.entity_id===task.id&&k.source_kind==='study_source')){
          fields.earliest_at=date?instant.parse(Temporal.PlainDate.from(date).toZonedDateTime(zone).toInstant().toString()):null;
        }
        await writeTask(local.repo,source,task,fields); close();
      } catch (e) { fail(message(e)); } finally { wait(false); }
    }}>
      {warnings.map(w => <p className="notice" key={w}>{w}</p>)}
      <Field label="Task title" required maxLength={200} value={draft.title} onChange={e => patch({title:e.target.value})} />
      <div className="pair">
        <Field label="Status" kind="select" value={draft.status} onChange={e => patch({status:enums.task_status.parse(e.target.value)})}>
          {enums.task_status.options.map(s => <option key={s} value={s}>{statusText(s)}</option>)}</Field>
        <Field label="Priority" kind="select" value={draft.priority} onChange={e => patch({priority:enums.task_priority.parse(e.target.value)})}>
          {enums.task_priority.options.map((s,i) => <option key={s} value={s}>{s.toUpperCase()} · {['Critical','High','Normal','Low'][i]}</option>)}</Field>
        <Field label="Due date" type="date" value={date} onChange={e => setDate(e.target.value)} />
        <Field label="Due time" type="time" value={time} onChange={e => setTime(e.target.value)} />
        <Field label="Estimate (minutes)" type="number" min={1} max={1440} value={draft.estimated_min ?? ''} onChange={e => patch({estimated_min:e.target.value ? Number(e.target.value) : null})} />
        <Field label="Top three today" kind="select" value={draft.top_date===today ? draft.top_rank ?? '' : ''} onChange={e => patch({top_rank:Number(e.target.value)||null,top_date:e.target.value ? today : null})}>
          <option value="">Unranked</option>{[1,2,3].map(n => <option key={n} value={n} disabled={occupied.some(t => t.top_rank===n)}>Slot {n}</option>)}</Field>
      </div>
      <small>Dates and times use {zone}.</small>
      <Field label="Domain" kind="select" value={draft.domain_id ?? ''} onChange={e => patch({domain_id:e.target.value ? uuid.parse(e.target.value) : null})}>
        <option value="">No domain</option>{source.records.domains.filter(d => !d.deleted_at && d.active).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</Field>
      <div className="pair"><Field label="Linked goal" kind="select" value={draft.goal_id ?? ''} onChange={e=>patch({goal_id:e.target.value?uuid.parse(e.target.value):null})}><option value="">No goal</option>{source.records.goals.filter(g=>!g.deleted_at).map(g=><option key={g.id} value={g.id}>{g.title}</option>)}</Field>
        <Field label="Linked project" kind="select" value={draft.project_id ?? ''} onChange={e=>patch({project_id:e.target.value?uuid.parse(e.target.value):null})}><option value="">No project</option>{source.records.projects.filter(p=>!p.deleted_at).map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</Field></div>
      <details><summary>Notes, tags & links</summary><div className="stack">
        <Field label="Description" kind="textarea" maxLength={20000} value={draft.description ?? ''} onChange={e => patch({description:e.target.value || null})} />
        <Field label="Tags, separated by commas" value={tags} onChange={e => setTags(e.target.value)} />
        <Field label="Parent task" kind="select" value={draft.parent_task_id ?? ''} onChange={e => patch({parent_task_id:e.target.value ? uuid.parse(e.target.value) : null})}>
          <option value="">No parent</option>{source.records.tasks.filter(t => !t.deleted_at && t.id!==task?.id).map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</Field>
      </div></details>
      {draft.checklist.map((item,i) => <div key={item.id} className="inline-row">
        <input type="checkbox" aria-label={`Complete item ${i+1}`} checked={item.done} onChange={() => patch({checklist:draft.checklist.map(c => c===item ? {...c,done:!c.done} : c)})} />
        <Field label={`Checklist item ${i+1}`} required maxLength={200} value={item.title} onChange={e => patch({checklist:draft.checklist.map(c => c===item ? {...c,title:e.target.value} : c)})} />
        <IconButton label={`Remove item ${i+1}`} onClick={() => patch({checklist:draft.checklist.filter(c => c!==item)})}><X /></IconButton>
      </div>)}
      <Button variant="secondary" disabled={draft.checklist.length>=100} onClick={() => patch({checklist:[...draft.checklist,{id:newId(),title:'',done:false}]})}><Plus />Checklist item</Button>
      {error && <p role="alert">{error}</p>}
      <Button type="submit" loading={busy}>{busy ? 'Saving…' : 'Save task'}</Button>
    </form>
  </Dialog>;
}

export function TaskList({ local, tasks, edit, empty }: { local: Local; tasks: Task[]; edit: (task: Task) => void; empty: string }) {
  const [trash,confirm] = useState<{ task: Task; state: State } | null>(null);
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  const { state, repo } = local;
  const zone = state.workspace.timezone;
  const today = dateAt(now(),zone);
  async function apply(t: Task, change: TaskFields | 'delete' | 'restore') {
    wait(true); fail('');
    try {
      const result = await writeTask(repo,trash?.state ?? state,t,change);
      const revision = result.revisions[0]!.local_revision;
      const label = change==='delete' ? 'Moved to trash' : change==='restore' ? 'Task restored' : change.status==='done' ? 'Task completed' : 'Task updated';
      const rollback = change==='delete' ? 'restore' : change==='restore' ? 'delete' : editable(t);
      local.offerUndo(label,() => writeTask(repo,{...state,revisions:{[t.id]:revision}},t,rollback));
      confirm(null);
    }
    catch (e) { fail(message(e)); } finally { wait(false); }
  }
  return <div className="items" aria-busy={busy}>
    {!tasks.length && <EmptyState>{empty}</EmptyState>}
    {tasks.map(t => {
      const done = t.status==='done';
      const starred = t.top_date===today && t.status!=='archived';
      const free = [1,2,3].find(n => !state.records.tasks.some(r => !r.deleted_at && r.status!=='archived' && r.top_date===today && r.top_rank===n));
      return <div className="task" key={t.id}>
        {!t.deleted_at && <label className="check"><input type="checkbox" checked={done} disabled={busy} aria-label={`${done ? 'Undo completion' : 'Complete'} ${t.title}`}
          onChange={() => apply(t,{...editable(t),status:done?'todo':'done',completed_at:done?null:now()})} /><Check /></label>}
        <button className="task-body" disabled={!!t.deleted_at || busy} onClick={() => edit(t)}>
          <b className={done?'line-through':''}>{t.title}</b>
          <small>{[t.priority.toUpperCase(),statusText(t.status),state.records.domains.find(d => d.id===t.domain_id)?.name,
            t.estimated_min && `${t.estimated_min} min`, dueLabel(t,zone), t.checklist.length ? `${t.checklist.filter(c => c.done).length}/${t.checklist.length} checked` : null,
            ...t.tags.map(tag => `#${tag}`)].filter(Boolean).join(' · ')}</small>
        </button>
        {t.deleted_at ? <Button variant="ghost" disabled={busy} onClick={() => apply(t,'restore')}><Undo2 />Restore</Button> : <>
          {t.status!=='archived' && <IconButton label={starred ? 'Remove from top three' : free ? 'Add to top three' : 'Top three full'} aria-pressed={starred} disabled={busy || (!free && !starred)}
            onClick={() => apply(t,{...editable(t),top_rank:starred ? null : free ?? null,top_date:starred ? null : today})}><Star fill={starred?'currentColor':'none'} /></IconButton>}
          <IconButton label={`Trash ${t.title}`} disabled={busy} onClick={() => {fail(''); confirm({task:t,state});}}><Trash2 /></IconButton>
        </>}
      </div>;
    })}
    {busy && <small role="status">Saving…</small>}{error && !trash && <p role="alert">{error}</p>}
    {trash && <Dialog title="Move task to trash?" close={() => { confirm(null); fail(''); }}>
      <p>“{trash.task.title}” and its checklist will move to Trash. You can restore them in Tasks.</p>
      {error && <p role="alert">{error}</p>}
      <Button variant="destructive" loading={busy} onClick={() => apply(trash.task,'delete')}>Move to trash</Button>
    </Dialog>}
  </div>;
}
