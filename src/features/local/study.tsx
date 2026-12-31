'use client';

import Link from 'next/link';

import { ScheduleWork } from './daily';

import { useState } from 'react';

import { Temporal } from '@js-temporal/polyfill';

import { ArrowRight,BookOpen,GraduationCap,Target } from 'lucide-react';

import { Button,Card,Dialog,EmptyState,Field,PageHeader,SectionHeader } from '../../components/ui';

import type { Local } from './settings';

import type { Instant } from '../../domain/time';

import type { UUID } from '../../domain/ids';

import { localDate } from '../../domain/time';

import { dateAt } from '../../domain/planner';

import { enums } from '../../domain/enums';

import type { EntityMap,WritableFields } from '../../domain/entities';

import { message } from './service';

import { base,batch } from './planning';

import { checksum,parseStudySource } from '../../domain/study-import';

import { commitImport,previewImport,type ImportDraft } from './import';



type Topic=EntityMap['study_topics'];

const statusLabel=(s:string)=>s.replace('_',' ');

export function SourceImporter({local}:{local:Local}) {

  const [draft,setDraft]=useState<ImportDraft|null>(null),[error,fail]=useState(''),[busy,wait]=useState(false),[result,done]=useState(''),[recoverySaved,saved]=useState(false);

  const [refs,setRefs]=useState<File[]>([]),[matches,setMatches]=useState<string[]>([]),[skip,setSkip]=useState<string[]>([]);

  async function choose(files:File[]) {

    setDraft(null);fail('');done('');saved(false);setRefs([]);setMatches([]);setSkip([]);

    const file=files[0];if(!file)return;

    wait(true);

    try {

      if(file.size>20*1024*1024)throw Error('Source exceeds 20 MiB.');

      if(files.length>1||/\.(docx|txt|md|png)$|^(student_lookup|aiml|tech |tech_|gateprep|gate_da|project_menu|plansync|weekly_routine)/i.test(file.name)){

        const {materials}=await import('../../domain/materials');

        const {source,references,skipped}=await materials(files);

        setRefs(references);setSkip(skipped);

        if(source)setDraft(await previewImport(local.repo,`${files.length} source files`,await checksum(JSON.stringify(source)),source));

      }else{

        const raw=await file.text(),source=parseStudySource(file.name,raw);

        setDraft(await previewImport(local.repo,file.name,await checksum(raw),source));

      }

    }catch(e){fail(message(e));}finally{wait(false);}

  }

  return <Card className="stack"><SectionHeader title="Import source"/><p>Select the CAREER folder, or choose a study plan, roadmap or schedule. Files stay on this device. For a schedule CSV use title, date, category, duration_min and optional start_time and end_time.</p>

    <Field label="Study or university source file" type="file" disabled={busy} accept=".json,.csv,.html,.htm,.docx,.md,.txt,.png" onChange={e=>{void choose(Array.from(e.target.files??[]));e.target.value='';}}/>

    <label>Import CAREER folder<input type="file" multiple {...{webkitdirectory:''}} disabled={busy} onChange={e=>{void choose(Array.from(e.target.files??[]));e.target.value='';}}/></label>

    {busy&&<p role="status">Processing local records...</p>}

    {!!refs.length&&<details><summary>Private references · available while this page stays open</summary>{refs.map(file=>file.name.endsWith('.png')?<Button key={file.name} variant="secondary" onClick={()=>{const url=URL.createObjectURL(new Blob([file],{type:'image/png'}));window.open(url,'_blank','noopener');setTimeout(()=>URL.revokeObjectURL(url),60000);}}>{file.name}</Button>:<form key={file.name} onSubmit={async e=>{e.preventDefault();try{const q=String(new FormData(e.currentTarget).get('query')).trim();if(q.length>=3)setMatches(await (await import('../../domain/materials')).lookup(file,q));}catch(e){fail(message(e));}}}><Field label="Student lookup" name="query" minLength={3} required/><Button type="submit">Search local directory</Button>{matches.map((m,i)=><p key={i}>{m}</p>)}</form>)}</details>}

    {error&&<p role="alert">{error}</p>}{result&&<p role="status">{result} <Link href="/calendar">Daily targets</Link> · <Link href="/study">Study library</Link></p>}

    {draft&&<Dialog title="Review source import" close={()=>!busy&&setDraft(null)}><div className="stack">

      <p><b>{draft.filename}</b> · SHA-256 {draft.checksum.slice(0,16)}…</p>

      <p>New records: {Object.entries(draft.counts).map(([k,v])=>`${k} ${v}`).join(' · ')||'none'} · Duplicates skipped: {draft.duplicates}</p>

      {error&&<p role="alert">{error}</p>}

      {draft.errors.map(error=><p role="alert" key={error}>{error}</p>)}
      {!!skip.length&&<p>Repeated material skipped · {skip.join(', ')}</p>}

      {draft.source.kind==='schedule'?<><p>Dates create daily targets. Only explicit time ranges reserve calendar time in {local.state.workspace.timezone}. Estimates can be edited.</p><details><summary>Review daily targets</summary>{draft.source.schedule?.map((t,i)=><p key={i}>{t.date} {t.start_time&&`${t.start_time}-${t.end_time}`} · {t.category} · {t.title} {t.duration_min&&`- ${t.duration_min} min`}</p>)}</details></>:<details><summary>Mapping preview</summary>{draft.source.kind==='study'?draft.source.roadmaps?.map(r=><section key={r.source_key??r.title}><b>{r.title}</b>{r.modules.slice(0,4).map(m=><p key={m.source_key??m.title}>{m.title}: {m.topics.slice(0,8).map(t=>t.title).join(' · ')}</p>)}</section>):<section><b>{draft.source.semester?.title}</b><p>{draft.source.semester?.courses.slice(0,20).map(c=>`${c.code} · ${c.title}`).join(' · ')}</p></section>}</details>}

      <p>Recovery snapshot prepared ({Math.round(draft.recovery.length/1024)} KiB). Existing records, including mastery, will not be overwritten.</p>

      <a download={`lifeaxis-recovery-${draft.checksum.slice(0,12)}.json`} href={`data:application/json;charset=utf-8,${encodeURIComponent(draft.recovery)}`} onClick={()=>saved(true)}>Download recovery snapshot</a>

      <Button loading={busy} disabled={!!draft.errors.length||!recoverySaved||!Object.keys(draft.counts).length} onClick={async()=>{wait(true);try{await commitImport(local.repo,draft);setDraft(null);done('Import committed. Recovery snapshot downloaded before the write.');}catch(e){fail(message(e));}finally{wait(false);}}}>Import new records</Button>

    </div></Dialog>}

  </Card>;

}



function StudyBudget({local,current}:{local:Local;current:Instant}) {

  const [budget,setBudget]=useState(local.state.workspace.settings.study_daily_budget_min),[busy,setBusy]=useState(false),[saved,setSaved]=useState(''),[error,fail]=useState('');

  const today=Temporal.PlainDate.from(dateAt(current,local.state.workspace.timezone));

  const horizon=Array.from({length:7},(_,index)=>today.add({days:index}));

  const loads=horizon.map(date=>local.state.records.study_topics.filter(t=>!t.deleted_at&&t.estimated_min&&t.target_start&&t.status!=='mastered').reduce((sum,t)=>{

    const start=Temporal.PlainDate.from(t.target_start!),end=Temporal.PlainDate.from(t.target_end??t.target_start!);

    if(Temporal.PlainDate.compare(start,date)>0||Temporal.PlainDate.compare(end,date)<0)return sum;

    const days=Math.max(1,start.until(end,{largestUnit:'day'}).days+1);

    return sum+Math.ceil(t.estimated_min!/days);

  },0));

  async function save() {

    setBusy(true);fail('');setSaved('');

    try {

      const state=await local.repo.snapshot();

      await local.repo.configure({...state.workspace,settings:{...state.workspace.settings,study_daily_budget_min:budget}},state.revisions[state.workspace.id]!,

        state.records.availability_windows.filter(w=>!w.deleted_at),state.records.domains.filter(d=>!d.deleted_at));

      setSaved('Study budget saved on this device.');

    } catch(e) {fail(message(e));} finally {setBusy(false);}

  }

  return <Card className="stack"><SectionHeader title="Study workload budget"/><div className="pair"><Field label="Daily study budget (minutes)" type="number" min={0} max={1440} value={budget} onChange={e=>setBudget(Number(e.target.value))}/><Button loading={busy} onClick={()=>void save()}>Save budget</Button></div>

    <p>Estimated minutes are spread across each topic’s target date range. Over budget means planned work exceeds your adjustable daily limit.</p>

    <div className="study-load">{horizon.map((date,index)=><p className={loads[index]!>budget?'overload':''} key={date.toString()}>{date.toString()} · {loads[index]} / {budget} min{loads[index]!>budget?' · Over budget':''}</p>)}</div>

    {saved&&<p role="status">{saved}</p>}{error&&<p role="alert">{error}</p>}</Card>;

}



function AttemptForm({local,topic,close,onSaved}:{local:Local;topic:Topic;close:()=>void;onSaved:(hasIndependentEvidence:boolean)=>void}) {

  const [kind,setKind]=useState<'gate_da'|'gate_cs'|'aptitude'|'dsa'>('gate_da'),[result,setResult]=useState<'unsolved'|'attempted'|'solved'|'reviewed'>('attempted');

  const [source,sourceSet]=useState(''),[duration,minutes]=useState(30),[attempted,qset]=useState(''),[correct,cset]=useState('');

  const [marks,mset]=useState(''),[maximum,maxSet]=useState(''),[complexity,complexSet]=useState(''),[notes,nset]=useState(''),[independent,indSet]=useState(true),[error,fail]=useState(''),[busy,wait]=useState(false);

  return <Dialog title={`Log attempt · ${topic.title}`} close={()=>!busy&&close()}><form className="stack" onSubmit={async e=>{e.preventDefault();wait(true);fail('');try{

    await local.repo.transact(s=>{const fields:WritableFields<'study_attempts'>={topic_id:topic.id,kind,source,occurred_at:new Date().toISOString() as never,duration_min:duration,result,independent,

      questions_attempted:attempted===''?null:Number(attempted),correct:correct===''?null:Number(correct),marks:marks===''?null:Number(marks),maximum_marks:maximum===''?null:Number(maximum),

      complexity:kind==='dsa'?complexity||null:null,notes:notes||null};

       return batch(s,[{...base(s,'study_attempts'),action:'create',base_version:0,fields}]);});

     onSaved(independent&&['solved','reviewed'].includes(result)&&notes.trim().length>=30);close();

  }catch(e){fail(message(e));}finally{wait(false);}}}>

    <div className="pair"><Field label="Track" kind="select" value={kind} onChange={e=>setKind(enums.attempt_kind.parse(e.target.value))}>{enums.attempt_kind.options.map(x=><option key={x}>{x}</option>)}</Field>

      <Field label="Result" kind="select" value={result} onChange={e=>setResult(enums.attempt_result.parse(e.target.value))}>{enums.attempt_result.options.map(x=><option key={x}>{x}</option>)}</Field></div>

    <Field label="Source (paper, PYQ, lesson or platform)" required value={source} onChange={e=>sourceSet(e.target.value)}/>

    <div className="pair"><Field label="Duration (minutes)" type="number" min={1} max={1440} required value={duration} onChange={e=>minutes(Number(e.target.value))}/>

      <Field label="Questions attempted (optional)" type="number" min={0} value={attempted} onChange={e=>qset(e.target.value)}/></div>

    <div className="pair"><Field label="Correct (optional)" type="number" min={0} value={correct} onChange={e=>cset(e.target.value)}/>

      <Field label="Marks (negative marks allowed)" type="number" step="0.01" value={marks} onChange={e=>mset(e.target.value)}/><Field label="Maximum marks" type="number" min="0.01" step="0.01" value={maximum} onChange={e=>maxSet(e.target.value)}/></div>

    {kind==='dsa'&&<Field label="Time and space complexity" required value={complexity} onChange={e=>complexSet(e.target.value)}/>}

    <Field label="Independent attempt notes (required for mastery evidence)" kind="textarea" minLength={30} maxLength={4000} value={notes} onChange={e=>nset(e.target.value)}/>

    <label><input type="checkbox" checked={independent} onChange={e=>indSet(e.target.checked)}/> I solved/reviewed this independently</label>

    {error&&<p role="alert">{error}</p>}<Button loading={busy} type="submit">Save attempt</Button>

  </form></Dialog>;

}



function TopicDetail({local,topic,onSchedule,onClose}:{local:Local;topic:Topic;onSchedule:()=>void;onClose:()=>void}) {

  const [title,setTitle]=useState(topic.title),[status,setStatus]=useState(topic.status),[evidence,setEvidence]=useState(topic.evidence??''),[review,setReview]=useState(topic.next_review??''),[description,setDescription]=useState(topic.description??'');

  const [attempt,setAttempt]=useState(false),[error,fail]=useState(''),[busy,wait]=useState(false);

  const [newIndependentEvidence,setIndependentEvidence]=useState(false);

  const prerequisites=local.state.records.topic_prerequisites.filter(p=>p.topic_id===topic.id&&!p.deleted_at);

  const missing=prerequisites.filter(p=>local.state.records.study_topics.find(t=>t.id===p.prerequisite_topic_id)?.status!=='mastered');

  const independent=newIndependentEvidence||local.state.records.study_attempts.some(a=>a.topic_id===topic.id&&a.independent&&['solved','reviewed'].includes(a.result)&&!!a.notes?.trim()&&a.notes.trim().length>=30);

  const ready=!missing.length;

  return <>

    <Dialog title="Topic details" close={onClose}><div className="stack">

      <Field label="Topic title" required value={title} onChange={e=>setTitle(e.target.value)}/>

      <Field label="Learning status" kind="select" value={status} onChange={e=>setStatus(enums.topic_status.parse(e.target.value))}>{enums.topic_status.options.map(s=><option key={s} value={s}>{statusLabel(s)}</option>)}</Field>

      <Field label="Evidence / reflection" kind="textarea" maxLength={10000} value={evidence} onChange={e=>setEvidence(e.target.value)}/>

      <Field label="Next review" type="date" value={review??''} onChange={e=>setReview(e.target.value)}/>

      <Field label="Notes" kind="textarea" maxLength={5000} value={description} onChange={e=>setDescription(e.target.value)}/>

      {prerequisites.length>0&&<p>Prerequisites: {prerequisites.map(p=>local.state.records.study_topics.find(t=>t.id===p.prerequisite_topic_id)?.title).join(', ')}{!ready&&' · Complete prerequisites first.'}</p>}

      {status==='mastered'&&(!independent||!evidence.trim()||!ready)&&<p role="alert">Mastery needs completed prerequisites, a reflection and a solved or reviewed independent attempt with meaningful notes. Task completion does not count.</p>}

      {error&&<p role="alert">{error}</p>}

      <div className="pair"><Button loading={busy} onClick={async()=>{wait(true);fail('');try{

        await local.repo.transact(s=>{const current=s.records.study_topics.find(t=>t.id===topic.id);if(!current||s.revisions[current.id]!==local.state.revisions[current.id])throw Error('Topic changed. Reopen it.');

          if(status==='mastered'&&(!ready||!independent||!evidence.trim()))throw Error('Mastery requires prerequisites, independent evidence and a reflection.');

          const next:WritableFields<'study_topics'>={module_id:current.module_id,status,title,description:description||null,sort_order:current.sort_order,source_key:current.source_key,

            difficulty:current.difficulty,estimated_min:current.estimated_min,target_start:current.target_start,target_end:current.target_end,

            resources:current.resources,evidence:evidence||null,next_review:review?localDate.parse(review):null,

            mastered_at:status==='mastered'?current.mastered_at??new Date().toISOString() as never:null};

          return batch(s,[{...base(s,'study_topics',current),action:'update',fields:next}]);});onClose();

      }catch(e){fail(message(e));}finally{wait(false);}}}>Save topic</Button>

      <Button variant="secondary" onClick={()=>setAttempt(true)}>Log attempt</Button><Link className="btn secondary" href={`/focus?topic=${topic.id}`}>Focus on this topic</Link></div>

      <Button variant="secondary" onClick={onSchedule}>Schedule this item</Button>

      {topic.target_start&&<p>Source date · {topic.target_start}</p>}

      {local.state.records.tasks.filter(t=>!t.deleted_at&&t.tags.includes(`topic:${topic.id}`)).map(t=><Link key={t.id} href={`/calendar?date=${t.due_date??""}`}>{t.due_date} · {t.status} · {t.title}</Link>)}

      <SectionHeader title="Attempts"/>{local.state.records.study_attempts.filter(a=>a.topic_id===topic.id&&!a.deleted_at).sort((a,b)=>b.occurred_at.localeCompare(a.occurred_at)).map(a=><p className="notice" key={a.id}>{a.kind} · {a.result} · {a.duration_min} min · {a.source}{a.questions_attempted!==null&&` · ${a.correct}/${a.questions_attempted}`}{a.complexity&&` · ${a.complexity}`}</p>)}

      <SectionHeader title="Resources"/>{topic.resources.length?topic.resources.map(r=><a key={r.url} href={r.url} target="_blank" rel="noreferrer">{r.title}</a>):<EmptyState>No resources added.</EmptyState>}

    </div></Dialog>{attempt&&<AttemptForm local={local} topic={topic} close={()=>setAttempt(false)} onSaved={setIndependentEvidence}/>}

  </>;

}



function MockForm({local,close}:{local:Local;close:()=>void}) {

  const [kind,setKind]=useState<'gate_da'|'gate_cs'|'aptitude'>('gate_da'),[title,setTitle]=useState(''),[marks,sm]=useState(''),[max,smax]=useState('100'),[attempted,sa]=useState(''),[correct,sc]=useState(''),[negative,sn]=useState(true),[duration,sd]=useState(180),[source,ss]=useState(''),[error,fail]=useState(''),[gaps,setGaps]=useState<string[]>([]);

  return <Dialog title="Log mock test" close={close}><form className="stack" onSubmit={async e=>{e.preventDefault();try{await local.repo.transact(s=>batch(s,[{...base(s,'mock_tests'),action:'create',base_version:0,fields:{kind,title,occurred_at:new Date().toISOString() as never,duration_min:duration,marks:Number(marks),maximum_marks:Number(max),

    questions_attempted:attempted===''?null:Number(attempted),correct:correct===''?null:Number(correct),topic_gaps:gaps as UUID[],negative_marking:negative,source,notes:null}}]));close();}catch(e){fail(message(e));}}}>

    <Field label="Track" kind="select" value={kind} onChange={e=>setKind(e.target.value as typeof kind)}><option value="gate_da">GATE DA</option><option value="gate_cs">GATE CS</option><option value="aptitude">Aptitude</option></Field>

    <Field label="Test name" required value={title} onChange={e=>setTitle(e.target.value)}/><Field label="Source" required value={source} onChange={e=>ss(e.target.value)}/>

    <div className="pair"><Field label="Marks (negative marking allowed)" type="number" step="0.01" required value={marks} onChange={e=>sm(e.target.value)}/><Field label="Maximum marks" type="number" min="0.01" step="0.01" required value={max} onChange={e=>smax(e.target.value)}/>

    <Field label="Duration (minutes)" type="number" min={1} max={1440} value={duration} onChange={e=>sd(Number(e.target.value))}/></div>

    <div className="pair"><Field label="Questions attempted (optional)" type="number" min={0} value={attempted} onChange={e=>sa(e.target.value)}/><Field label="Correct (optional)" type="number" min={0} value={correct} onChange={e=>sc(e.target.value)}/></div>

    {local.state.records.study_topics.filter(t=>!t.deleted_at).length>0&&<fieldset><legend>Topic gaps (optional)</legend>{local.state.records.study_topics.filter(t=>!t.deleted_at).map(t=><label className="check-row" key={t.id}><input type="checkbox" checked={gaps.includes(t.id)} onChange={e=>setGaps(e.target.checked?[...gaps,t.id]:gaps.filter(id=>id!==t.id))}/>{t.title}</label>)}</fieldset>}

    <label><input type="checkbox" checked={negative} onChange={e=>sn(e.target.checked)}/> Negative marking applies</label>

    <p>Accuracy is shown only when attempted and correct counts are entered.</p>{error&&<p role="alert">{error}</p>}<Button type="submit">Save mock</Button>

  </form></Dialog>;

}



export function Study({local,current,detail}:{local:Local;current:Instant;detail?:string}) {

  const [schedule,plan]=useState<Topic|null>(null),[limit,show]=useState(80);

  const [query,search]=useState(()=>typeof window==='undefined'?'':new URLSearchParams(window.location.search).get('find')??''),[filter,setFilter]=useState('all'),[selected,pick]=useState<Topic|null>(null),[mock,setMock]=useState(false),[domain,choose]=useState('');

  const data=local.state.records,today=dateAt(current,local.state.workspace.timezone);

  const roadmaps=data.roadmaps.filter(r=>!r.deleted_at),modules=data.study_modules.filter(m=>!m.deleted_at),topics=data.study_topics.filter(t=>!t.deleted_at);

  const byModule=new Map(modules.map(m=>[m.id,m])),byRoadmap=new Map(roadmaps.map(r=>[r.id,r]));

  const totals=new Map<UUID,number>();

  for(const t of topics){const id=byModule.get(t.module_id)?.roadmap_id;if(id)totals.set(id,(totals.get(id)??0)+1);}

  const order=new Map(modules.sort((a,b)=>a.roadmap_id.localeCompare(b.roadmap_id)||a.sort_order-b.sort_order).map((m,i)=>[m.id,i]));
  const visible=topics.sort((a,b)=>(order.get(a.module_id)??0)-(order.get(b.module_id)??0)||a.sort_order-b.sort_order).filter(t=>{const m=byModule.get(t.module_id),r=m&&byRoadmap.get(m.roadmap_id);return (!domain||r?.id===domain)&&(!detail||r?.id===detail||r?.source_key===detail||r?.title.toLowerCase()===decodeURIComponent(detail).toLowerCase())&&

    (filter==='all'||filter==='due'?filter==='all'||!!t.next_review&&t.next_review<=today:filter===t.status)&&(`${t.title} ${t.description??""} ${m?.title??''} ${r?.title??''}`).toLowerCase().includes(query.toLowerCase());});

  const learning=topics.filter(t=>t.status!=='not_started').length,mastered=topics.filter(t=>t.status==='mastered').length;

  const due=topics.filter(t=>t.next_review&&t.next_review<=today&&t.status!=='mastered');

  const mockAverage=data.mock_tests.length?data.mock_tests.reduce((s,m)=>s+m.marks/m.maximum_marks,0)/data.mock_tests.length:null;

  const renderTopic=(t:Topic)=>{const m=byModule.get(t.module_id),r=m&&byRoadmap.get(m.roadmap_id);return <button className="topic-row" key={t.id} onClick={()=>pick(t)}>

    <span><b>{t.title}</b><small>{r?.title} · {m?.title} · {statusLabel(t.status)}</small></span><span>{t.next_review&&t.next_review<=today?'Review due':t.next_review??'No review date'} <ArrowRight/></span></button>;};

  return <><PageHeader title={detail?roadmaps.find(r=>r.id===detail||r.source_key===detail)?.title??'Study roadmap':'Study'} actions={<Button variant="secondary" onClick={()=>setMock(true)}>Log mock test</Button>}>

    <p>Learning progress and independent mastery are tracked separately.</p></PageHeader>

    <div className="summary"><Card className="stat"><div className="stat-label"><BookOpen/> Learning</div><strong>{topics.length?Math.round(learning/topics.length*100):0}%</strong><small>{learning} of {topics.length} started</small></Card>

      <Card className="stat"><div className="stat-label"><Target/> Mastered</div><strong>{topics.length?Math.round(mastered/topics.length*100):0}%</strong><small>{mastered} independently evidenced</small></Card>

      <Card className="stat"><div className="stat-label"><GraduationCap/> Mock average</div><strong>{mockAverage===null?'—':`${Math.round(mockAverage*100)}%`}</strong><small>{data.mock_tests.length} tests · marks / total</small></Card>

      <Card className="stat"><div className="stat-label">Revision due</div><strong>{due.length}</strong><small>Review dates reached</small></Card></div>

    <StudyBudget local={local} current={current}/>

    <SourceImporter local={local}/>
    {!roadmaps.length?<><Card className="stack"><h2>No imported study plan</h2><EmptyState>Import a study source you’re authorized to use. Progress is not inferred from source structure.</EmptyState></Card></>:<div className="study-grid">

      <Card className="stack"><SectionHeader title="Roadmaps"/><Link href="/calendar">Open daily targets</Link>{roadmaps.map(r=><button key={r.id} className="topic-row" aria-pressed={domain===r.id} onClick={()=>choose(domain===r.id?'':r.id)}><span><b>{r.title}</b><small>{modules.filter(m=>m.roadmap_id===r.id).length} modules · {totals.get(r.id)??0} topics</small></span><ArrowRight/></button>)}

      </Card>

      <Card className="stack"><div className="filters"><Field label="Search study" type="search" value={query} onChange={e=>search(e.target.value)}/><Field label="Filter status" kind="select" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All</option><option value="due">Review due</option>{enums.topic_status.options.map(s=><option key={s} value={s}>{statusLabel(s)}</option>)}</Field></div>

        <SectionHeader title={detail?'Ordered topic hierarchy':'Topics'}/>{visible.length?<>{visible.slice(0,limit).map(renderTopic)}{visible.length>limit&&<Button variant="secondary" onClick={()=>show(limit+80)}>Show more · {visible.length-limit} remaining</Button>}</>:<EmptyState>No matching topics.</EmptyState>}

      </Card></div>}

    <Card className="stack"><SectionHeader title="GATE DA · GATE CS · Aptitude · DSA"/>{data.mock_tests.length?data.mock_tests.slice().sort((a,b)=>b.occurred_at.localeCompare(a.occurred_at)).slice(0,8).map(m=><p className="notice" key={m.id}>{m.kind} · {m.title} · {m.marks}/{m.maximum_marks} marks · {m.questions_attempted===null||m.questions_attempted===0?'accuracy unavailable':`${Math.round(m.correct!/m.questions_attempted*100)}% accuracy`}{m.topic_gaps.length>0&&` · Topic gaps: ${m.topic_gaps.map(id=>topics.find(t=>t.id===id)?.title).filter(Boolean).join(', ')}`}</p>):<EmptyState>No mock tests logged. Accuracy stays unavailable when attempted counts are unknown.</EmptyState>}

      {data.study_attempts.filter(a=>a.kind==='dsa').length>0&&<p>DSA independent attempts and lesson reviews are distinct records; only independent solved/reviewed evidence can support mastery.</p>}</Card>

    {schedule&&<ScheduleWork topic={schedule} category={roadmaps.find(r=>r.id===byModule.get(schedule.module_id)?.roadmap_id)?.title} date={schedule.target_start&&schedule.target_start>=today?schedule.target_start:today} close={()=>plan(null)}/>}

    {selected&&<TopicDetail onSchedule={()=>{plan(selected);pick(null);}} local={local} topic={selected} onClose={()=>pick(null)}/ >}{mock&&<MockForm local={local} close={()=>setMock(false)}/ >}

  </>;

}

