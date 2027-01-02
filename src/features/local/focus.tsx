'use client';
import { useEffect,useState } from 'react';
import { Timer } from 'lucide-react';
import { RouteLink } from '../../components/navigation';
import { Button,Card,Field,PageHeader } from '../../components/ui';
import { elapsed,transition,type Session } from '../../domain/focus';
import { uuid } from '../../domain/ids';
import { dayOf,minute } from '../../domain/recurrence';
import type { Local } from './settings';
import { base,batch } from './planning';
import { message } from './service';

export function focusAction(local:Pick<Local,'repo'|'state'>,session:Session|undefined,action:'start'|'pause'|'resume'|'end',target=25,task='',topic='') {
  const {repo}=local;
  return repo.transact((s,at)=>{
    if(action==='start') {
      const task_id=task?uuid.parse(task):null;
      return batch(s,[{...base(s,'focus_sessions'),action:'create',base_version:0,fields:{target_min:target,status:'running',started_at:at,ended_at:null,
        task_id,topic_id:topic?uuid.parse(topic):null,domain_id:s.records.tasks.find(t=>t.id===task_id)?.domain_id??null,intervals:[{start_at:at,end_at:null}]}}]);
    }
    if(!session) throw Error('No active session.');
    return batch(s,[{...base(s,'focus_sessions',session),action:'update',fields:transition(session,action,at)}]);
  });
}
function duration(ms:number) {
  const seconds=Math.floor(ms/1000);
  return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
export function Focus({local,compact=false}:{local:Local;compact?:boolean}) {
  const {records,workspace}=local.state;
  const sessions=records.focus_sessions.filter(s=>!s.deleted_at);
  const active=sessions.find(s=>!s.ended_at);
  const [at,tick]=useState(()=>Date.now());
  const [mode,choose]=useState('Pomodoro');
  const [target,set]=useState(25),[task,link]=useState(''),[topic,study]=useState('');
  const [error,fail]=useState(''),[busy,wait]=useState(false);
  useEffect(()=>{
    const update=()=>tick(Date.now());
    update(); const timer=setInterval(update,active?1000:30000);
    document.addEventListener('visibilitychange',update);
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',update);};
  },[active]);
  useEffect(()=>{const requested=new URLSearchParams(window.location.search).get('topic');if(requested&&records.study_topics.some(t=>t.id===requested&&!t.deleted_at))study(requested);},[records.study_topics]);
  async function run(action:Parameters<typeof focusAction>[2]) {
    wait(true);fail('');
    try {await focusAction(local,active,action,mode==='Pomodoro'?25:target,task,topic);}
    catch(e){fail(message(e));}finally{wait(false);}
  }
  const since=dayOf(at,workspace.timezone).toZonedDateTime(workspace.timezone).epochMilliseconds;
  const actual=sessions.reduce((sum,s)=>sum+elapsed(s,at,since),0);
  const remaining=active?active.target_min*minute-elapsed(active,at):0;
  const title=(s:Session)=>[records.tasks.find(t=>t.id===s.task_id)?.title,records.study_topics.find(t=>t.id===s.topic_id)?.title].filter(Boolean).join(' · ')||'Unlinked focus';
  const card=<Card className="stack"><h2><Timer/> Focus time</h2><p>Today · {duration(actual)} focused (min:sec)</p>
    {active?<><strong className="text-3xl tabular-nums" role="timer">{remaining<=0?'+':''}{duration(Math.abs(remaining))}</strong>
      <p>{title(active)} · {active.status} · {active.target_min} min target</p>
      {remaining<=0&&<p role="status">Target reached. End the session to log your time and take a break.</p>}
      <div className="pair"><Button disabled={busy} onClick={()=>run(active.status==='running'?'pause':'resume')}>{active.status==='running'?'Pause':'Resume'}</Button>
        <Button disabled={busy} variant="secondary" onClick={()=>run('end')}>End session</Button></div></>:
      <form className="stack" onSubmit={e=>{e.preventDefault();void run('start');}}>
        <Field label="Focus mode" kind="select" value={mode} onChange={e=>choose(e.target.value)}><option value="Pomodoro">Pomodoro · 25 min</option><option>Custom</option></Field>
        {mode==='Custom'&&<Field label="Target minutes" type="number" min={1} max={1440} required value={target||''} onChange={e=>set(Number(e.target.value))}/>}
        <Field label="Focus task" kind="select" value={task} onChange={e=>link(e.target.value)}><option value="">No task</option>{records.tasks.filter(t=>!t.deleted_at&&t.status!=='archived').map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</Field>
        <Field label="Study topic" kind="select" value={topic} onChange={e=>study(e.target.value)}><option value="">{records.study_topics.length?'No topic':'No topics available'}</option>{records.study_topics.filter(t=>!t.deleted_at).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</Field>
        <Button type="submit" loading={busy}>Start focus</Button></form>}
    {error&&<p role="alert">{error}</p>}</Card>;
  if(compact) return <div className="widget-tool">{card}<RouteLink href="/focus">Session history</RouteLink></div>;
  return <><PageHeader title="Focus"/><div className="panels prefs">{card}<Card className="stack"><h2>Session history</h2>
    {!sessions.some(s=>s.ended_at)&&<p>No finished sessions.</p>}
    {sessions.filter(s=>s.ended_at).sort((a,b)=>Date.parse(b.started_at)-Date.parse(a.started_at)).map(s=><div className="notice" key={s.id}><b>{title(s)}</b><p>{new Date(s.started_at).toLocaleString(workspace.locale,{timeZone:workspace.timezone})} · {duration(elapsed(s,at))} focused</p></div>)}
  </Card></div></>;
}
