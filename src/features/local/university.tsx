'use client';
import { useMemo,useState } from 'react';
import { AlertTriangle,CalendarPlus,Plus } from 'lucide-react';
import { Button,Card,Dialog,EmptyState,Field,PageHeader,SectionHeader } from '../../components/ui';
import type { Local } from './settings';
import type { Instant } from '../../domain/time';
import { instant,localDate } from '../../domain/time';
import type { UUID } from '../../domain/ids';
import { dateAt } from '../../domain/planner';
import { events,conflicts } from '../../domain/recurrence';
import type { EntityMap } from '../../domain/entities';
import { base,batch } from './planning';
import { blankTask } from '../../domain/planner';
import { message,newId } from './service';
import { attendanceSummary } from '../../domain/university';
import { SourceImporter } from './study';

type Course=EntityMap['courses'];
function SemesterForm({local,close}:{local:Local;close:()=>void}) {
  const [title,set]=useState(''),[year,academic]=useState('2027'),[term,period]=useState('Semester 1'),[start,from]=useState(''),[end,to]=useState(''),[error,fail]=useState('');
  return <Dialog title="Add semester" close={close}><form className="stack" onSubmit={async e=>{e.preventDefault();try{await local.repo.transact(s=>batch(s,[{...base(s,'semesters'),action:'create',base_version:0,fields:{title,academic_year:year,term,start_date:localDate.parse(start),end_date:localDate.parse(end)}}]));close();}catch(e){fail(message(e));}}}>
    <Field label="Semester name" required value={title} onChange={e=>set(e.target.value)}/><div className="pair"><Field label="Academic year" required value={year} onChange={e=>academic(e.target.value)}/><Field label="Term" required value={term} onChange={e=>period(e.target.value)}/></div>
    <div className="pair"><Field label="Starts" type="date" required value={start} onChange={e=>from(e.target.value)}/><Field label="Ends" type="date" required value={end} onChange={e=>to(e.target.value)}/></div>{error&&<p role="alert">{error}</p>}<Button type="submit">Save semester</Button>
  </form></Dialog>;
}
function CourseForm({local,semester,close}:{local:Local;semester:EntityMap['semesters'];close:()=>void}) {
  const [code,setCode]=useState(''),[title,setTitle]=useState(''),[room,setRoom]=useState(''),[credits,setCredits]=useState(''),[error,fail]=useState('');
  return <Dialog title="Add course" close={close}><form className="stack" onSubmit={async e=>{e.preventDefault();try{await local.repo.transact(s=>batch(s,[{...base(s,'courses'),action:'create',base_version:0,fields:{semester_id:semester.id,code,title,room:room||null,instructor:null,credits:credits===''?null:Number(credits)}}]));close();}catch(e){fail(message(e));}}}>
    <Field label="Course code" required value={code} onChange={e=>setCode(e.target.value)}/><Field label="Course name" required value={title} onChange={e=>setTitle(e.target.value)}/><div className="pair"><Field label="Room" value={room} onChange={e=>setRoom(e.target.value)}/><Field label="Credits" type="number" min={0} step="0.5" value={credits} onChange={e=>setCredits(e.target.value)}/></div>{error&&<p role="alert">{error}</p>}<Button type="submit">Save course</Button></form></Dialog>;
}
function ClassForm({local,course,close}:{local:Local;course:Course;close:()=>void}) {
  const [title,set]=useState(course.title),[date,day]=useState(''),[time,start]=useState('09:00'),[endTime,end]=useState('10:00'),[weekday,week]=useState('1'),[error,fail]=useState('');
  const zone=local.state.workspace.timezone;
  return <Dialog title="Add recurring class or lab" close={close}><form className="stack" onSubmit={async e=>{e.preventDefault();try{
    const dtstart=`${date}T${time}`;
    const a=Temporal.PlainDateTime.from(dtstart).toZonedDateTime(zone,{disambiguation:'reject'}).toInstant();
    const b=Temporal.PlainDateTime.from(`${date}T${endTime}`).toZonedDateTime(zone,{disambiguation:'reject'}).toInstant();
    if(b.epochMilliseconds<=a.epochMilliseconds)throw Error('End must follow start. Split overnight classes at midnight.');
    await local.repo.transact(s=>batch(s,[{...base(s,'recurrence_rules'),action:'create',base_version:0,fields:{title,timezone:zone,dtstart_local:dtstart,duration_min:(b.epochMilliseconds-a.epochMilliseconds)/60000,
      rule:`FREQ=WEEKLY;BYDAY=${['MO','TU','WE','TH','FR','SA','SU'][Number(weekday)-1]};UNTIL=${course.deleted_at?'20271231':local.state.records.semesters.find(x=>x.id===course.semester_id)?.end_date.replaceAll('-','')??'20271231'}`,
      kind:'fixed',domain_id:null,course_id:course.id,task_id:null,until_date:null}}]));close();
    }catch(e){fail(message(e));}}}>
      <Field label="Class title" required value={title} onChange={e=>set(e.target.value)}/><Field label="First date" type="date" min={local.state.records.semesters.find(x=>x.id===course.semester_id)?.start_date} max={local.state.records.semesters.find(x=>x.id===course.semester_id)?.end_date} required value={date} onChange={e=>day(e.target.value)}/>
      <div className="pair"><Field label="Weekday" kind="select" value={weekday} onChange={e=>week(e.target.value)}>{['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((d,i)=><option key={d} value={i+1}>{d}</option>)}</Field><Field label="Start time" type="time" required value={time} onChange={e=>start(e.target.value)}/><Field label="End time" type="time" required value={endTime} onChange={e=>end(e.target.value)}/></div>
      <p>Creates a recurring fixed calendar commitment through the semester end. Existing overlaps are reported without moving commitments.</p>{error&&<p role="alert">{error}</p>}<Button type="submit">Add recurring class</Button>
    </form></Dialog>;
}
import {Temporal} from '@js-temporal/polyfill';

function AssessmentForm({local,course,close}:{local:Local;course:Course;close:()=>void}) {
  const [title,set]=useState(''),[kind,select]=useState<'assignment'|'quiz'|'exam'|'lab'|'other'>('assignment'),[date,when]=useState(''),[time,at]=useState(''),[task,makeTask]=useState(true),[error,fail]=useState('');
  return <Dialog title="Add assessment or deadline" close={close}><form className="stack" onSubmit={async e=>{e.preventDefault();try{await local.repo.transact(s=>{
    const due_at=date&&time?instant.parse(Temporal.PlainDate.from(date).toPlainDateTime(time).toZonedDateTime(s.workspace.timezone,{disambiguation:'reject'}).toInstant().toString()):null;
    const taskId=task?newId():null;const ops=[] as import('../../domain/ports').Mutation[];
    if(taskId){const fields=blankTask(title);fields.status='todo';fields.due_at=due_at;fields.due_date=date&&!time?localDate.parse(date):null;
      const taskBase=base(s,'tasks');ops.push({...taskBase,record_id:taskId,action:'create',base_version:0,fields});}
    ops.push({...base(s,'assessments'),action:'create',base_version:0,fields:{course_id:course.id,title,kind,due_at,due_date:date&&!time?localDate.parse(date):null,task_id:taskId,status:'planned',marks:null,maximum_marks:null,notes:null}});
    return batch(s,ops);
  });close();}catch(e){fail(message(e));}}}>
    <Field label="Title" required value={title} onChange={e=>set(e.target.value)}/><Field label="Type" kind="select" value={kind} onChange={e=>select(e.target.value as typeof kind)}>{['assignment','quiz','exam','lab','other'].map(x=><option key={x}>{x}</option>)}</Field>
    <div className="pair"><Field label="Due date" type="date" value={date} onChange={e=>when(e.target.value)}/><Field label="Due time (optional)" type="time" value={time} onChange={e=>at(e.target.value)}/></div>
    <label><input type="checkbox" checked={task} onChange={e=>makeTask(e.target.checked)}/> Create a linked task</label>{error&&<p role="alert">{error}</p>}<Button type="submit">Save assessment</Button>
  </form></Dialog>;
}

export function University({local,current}:{local:Local;current:Instant}) {
  const [semester,setSemester]=useState<EntityMap['semesters']|null>(null),[course,setCourse]=useState<Course|null>(null),[modal,setModal]=useState<'semester'|'course'|'class'|'assessment'|null>(null),[error,fail]=useState('');
  const records=local.state.records,zone=local.state.workspace.timezone;
  const active=records.semesters.filter(s=>!s.deleted_at).sort((a,b)=>b.start_date.localeCompare(a.start_date));
  const selected=semester??active.find(s=>s.start_date<=dateAt(current,zone)&&dateAt(current,zone)<=s.end_date)??active[0]??null;
  const courses=records.courses.filter(c=>!c.deleted_at&&c.semester_id===selected?.id);
  const start=selected?Temporal.PlainDate.from(selected.start_date).toZonedDateTime(zone).epochMilliseconds:Date.parse(current);
  const end=selected?Temporal.PlainDate.from(selected.end_date).add({days:1}).toZonedDateTime(zone).epochMilliseconds:start+31*86400000;
  const blocks=useMemo(()=>events(local.state,start,end),[local.state,start,end]);
  const overlaps=conflicts(blocks.filter(e=>e.block.kind==='fixed'));
  function attendance(courseId:string) {
    return attendanceSummary(records.attendance.filter(a=>a.course_id===courseId));
  }
  async function mark(courseId:UUID,status:'present'|'absent'|'excused') {
    try{await local.repo.transact(s=>batch(s,[{...base(s,'attendance'),action:'create',base_version:0,fields:{course_id:courseId,occurred_on:localDate.parse(dateAt(current,zone)),status,scheduled_min:60,notes:null}}]));fail('Attendance saved. Denominator counts present + absent; excused is excluded.');}
    catch(e){fail(message(e));}
  }
  return <><PageHeader title="University" actions={<Button onClick={()=>setModal('semester')}><Plus/>Add semester</Button>}><p>Timetable conflicts remain visible. No class is shifted automatically.</p></PageHeader>
    <SourceImporter local={local}/>
    {!selected?<Card><EmptyState>No semester recorded. Add one or import an approved semester and course list.</EmptyState></Card>:<>
      <Card className="stack"><div className="pair"><Field label="Semester" kind="select" value={selected.id} onChange={e=>setSemester(active.find(s=>s.id===e.target.value)??null)}>{active.map(s=><option key={s.id} value={s.id}>{s.title} · {s.academic_year} · {s.start_date}–{s.end_date}</option>)}</Field><Button onClick={()=>setModal('course')}><Plus/>Add course</Button></div>
      <p>{blocks.length} scheduled class/lab events · {records.attendance.filter(a=>!a.deleted_at).length} attendance records</p></Card>
       {overlaps.size>0&&<Card><div role="alert"><h2><AlertTriangle/> Fixed timetable conflicts</h2><p>{overlaps.size} blocks overlap. Review the calendar; commitments were not changed.</p></div></Card>}
      <div className="study-grid"><Card className="stack"><SectionHeader title="Courses"/>{courses.length?courses.map(c=>{const a=attendance(c.id);return <section className="course-card" key={c.id}><h2>{c.code} · {c.title}</h2><p>{c.room??'Room not set'} · Attendance {a.percent===null?'No records':`${a.percent}% (${a.present}/${a.total} sessions)`}</p>
        <div className="inline-row"><Button variant="secondary" onClick={()=>void mark(c.id,'present')}>Present</Button><Button variant="secondary" onClick={()=>void mark(c.id,'absent')}>Absent</Button><Button variant="ghost" onClick={()=>void mark(c.id,'excused')}>Excused</Button></div>
        <div className="inline-row"><Button variant="secondary" onClick={()=>{setCourse(c);setModal('class');}}><CalendarPlus/>Class / lab</Button><Button variant="secondary" onClick={()=>{setCourse(c);setModal('assessment');}}><Plus/>Assessment</Button></div>
        </section>;}):<EmptyState>No courses in this semester.</EmptyState>}</Card>
      <Card className="stack"><SectionHeader title="Assignments and exams"/>{records.assessments.filter(a=>!a.deleted_at&&courses.some(c=>c.id===a.course_id)).length?records.assessments.filter(a=>!a.deleted_at&&courses.some(c=>c.id===a.course_id)).map(a=><p className="notice" key={a.id}><b>{a.title}</b> · {a.kind} · {a.due_date??a.due_at??'No deadline'} · {a.status}{a.task_id?' · linked task':''}</p>):<EmptyState>No assessments recorded.</EmptyState>}
        <SectionHeader title="Upcoming fixed classes"/>{blocks.slice(0,12).map(b=><p className="notice" key={b.key}>{new Date(b.start).toLocaleString(local.state.workspace.locale,{timeZone:zone})} · {b.block.title} · fixed</p>)}
      </Card></div></>}
    {error&&<p role="status">{error}</p>}
    {modal==='semester'&&<SemesterForm local={local} close={()=>setModal(null)}/>}
    {modal==='course'&&selected&&<CourseForm local={local} semester={selected} close={()=>setModal(null)}/>}
    {modal==='class'&&course&&<ClassForm local={local} course={course} close={()=>setModal(null)}/>}
    {modal==='assessment'&&course&&<AssessmentForm local={local} course={course} close={()=>setModal(null)}/>}
  </>;
}
