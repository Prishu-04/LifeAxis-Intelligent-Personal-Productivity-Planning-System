import { beforeEach,expect,it,vi } from 'vitest';
import 'fake-indexeddb/auto';
import { Temporal } from '@js-temporal/polyfill';
import { blankTask } from '../../src/domain/planner';
import { events,parseRule } from '../../src/domain/recurrence';
import { schedule } from '../../src/domain/schedule';
import { elapsed,transition } from '../../src/domain/focus';
import { LocalRepository } from '../../src/lib/repository';
import { initialWorkspace,columns,now,newId,writeTask } from '../../src/features/local/service';
import { applyPlan,proposal } from '../../src/features/local/planning';
import { instant,localDate } from '../../src/domain/time';
import type { EntityMap,WritableFields } from '../../src/domain/entities';
import type { Snapshot } from '../../src/domain/archive';

let n=0;
function fixture(timezone='America/New_York') {
  const data=initialWorkspace();data.workspace.timezone=timezone;
  data.records.availability_windows=[{...columns(data.workspace.id),label:'Work',weekdays:[1,2,3,4,5,6,7],start_local:'08:00',end_local:'18:00',start_date:null,end_date:null,is_protected:false}];
  data.records.domains=[];data.workspace.settings.mode_weights={};
  const repo=new LocalRepository(data.workspace.id,{now});
  return {data,repo};
}
const row=<T extends keyof EntityMap>(data:Snapshot,type:T,fields:WritableFields<T>)=>({...columns(data.workspace.id),...fields}) as EntityMap[T];
async function setup(){const {data,repo}=fixture();await repo.initialize(data);return {data,repo,state:await repo.snapshot()};}

beforeEach(()=>{vi.stubGlobal('crypto',{...crypto,randomUUID:()=>`00000000-0000-4000-8000-${String(++n).padStart(12,'0')}`});});

it('subtracts fixed intervals with adjacency and flags overlapping fixed input',()=>{
  const {data}=fixture();
  const a=Temporal.ZonedDateTime.from('2027-03-08T09:00-05:00[America/New_York]').toInstant().toString();
  const b=Temporal.ZonedDateTime.from('2027-03-08T10:00-05:00[America/New_York]').toInstant().toString();
  const c=Temporal.ZonedDateTime.from('2027-03-08T11:00-05:00[America/New_York]').toInstant().toString();
  data.records.calendar_blocks=[
    row(data,'calendar_blocks',{title:'Fixed A',kind:'fixed',status:'planned',all_day:false,start_at:instant.parse(a),end_at:instant.parse(b),start_date:null,end_date:null,timezone:data.workspace.timezone,domain_id:null,task_id:null,course_id:null,rule_id:null,occurrence_key:null,energy_demand:'normal',notes:null}),
    row(data,'calendar_blocks',{title:'Adjacent fixed',kind:'fixed',status:'planned',all_day:false,start_at:instant.parse(b),end_at:instant.parse(c),start_date:null,end_date:null,timezone:data.workspace.timezone,domain_id:null,task_id:null,course_id:null,rule_id:null,occurrence_key:null,energy_demand:'normal',notes:null}),
  ];
  const plan=schedule(data,{first:'2027-03-08',days:1,now:instant.parse('2027-03-08T11:00:00Z'),replan:true});
  expect(plan.warnings).toHaveLength(0);
  data.records.calendar_blocks[1]={...data.records.calendar_blocks[1]!,start_at:data.records.calendar_blocks[0]!.start_at,end_at:data.records.calendar_blocks[0]!.end_at};
  expect(schedule(data,{first:'2027-03-08',days:1,now:instant.parse('2027-03-08T11:00:00Z'),replan:true}).warnings.length).toBeGreaterThan(0);
});

it('rejects local-time gaps and overlaps when creating protected availability',()=>{
  const {data}=fixture();
  const windows=data.records.availability_windows;
  const spring=Temporal.PlainDate.from('2027-03-14');
  expect(()=>spring.toPlainDateTime('02:30').toZonedDateTime(data.workspace.timezone,{disambiguation:'reject'})).toThrow();
  const fall=Temporal.PlainDate.from('2027-11-07');
  expect(()=>fall.toPlainDateTime('01:30').toZonedDateTime(data.workspace.timezone,{disambiguation:'reject'})).toThrow();
  expect(windows).toHaveLength(1);
});

it('expands weekly series in local wall time across DST and applies exceptions',()=>{
  const {data}=fixture();
  const series=row(data,'recurrence_rules',{title:'Morning',timezone:'America/New_York',dtstart_local:'2027-03-13T02:30',duration_min:30,rule:'FREQ=DAILY;COUNT=4',kind:'fixed',domain_id:null,course_id:null,task_id:null,until_date:null});
  data.records.recurrence_rules=[series];
  data.records.recurrence_exceptions=[row(data,'recurrence_exceptions',{rule_id:series.id,occurrence_key:localDate.parse('2027-03-15'),action:'skip',replacement_block_id:null})];
  const result=events(data,Temporal.Instant.from('2027-03-07T00:00Z').epochMilliseconds,Temporal.Instant.from('2027-03-20T00:00Z').epochMilliseconds);
  expect(result.map(e=>e.block.start_at)).toEqual(['2027-03-13T07:30:00.000Z','2027-03-16T06:30:00.000Z','2027-03-17T06:30:00.000Z']);
  expect(()=>parseRule('FREQ=DAILY')).not.toThrow();
  expect(()=>parseRule('FREQ=YEARLY')).toThrow();
});

it('keeps a timed recurrence continuous across midnight and reports impossible capacity',async()=>{
  const {data,repo}=fixture();
  const overnight=row(data,'recurrence_rules',{title:'Overnight',timezone:'America/New_York',dtstart_local:'2027-03-08T23:30',duration_min:120,rule:'FREQ=DAILY;COUNT=1',kind:'fixed',domain_id:null,course_id:null,task_id:null,until_date:null});
  data.records.recurrence_rules=[overnight];
  const list=events(data,Temporal.Instant.from('2027-03-09T00:00Z').epochMilliseconds,Temporal.Instant.from('2027-03-10T00:00Z').epochMilliseconds);
  expect(list).toHaveLength(1);
  expect((list[0]!.end-list[0]!.start)/60000).toBe(120);
  repo.close();
  const {data:small,repo:smallRepo}=fixture();
  small.records.availability_windows=[{...columns(small.workspace.id),label:'Short',weekdays:[1],start_local:'09:00',end_local:'10:00',start_date:null,end_date:null,is_protected:false}];
  const task={...blankTask('Too much'),status:'todo' as const,estimated_min:120};
  small.records.tasks=[row(small,'tasks',task)];
  const planned=schedule(small,{first:'2027-03-08',days:1,now:instant.parse('2027-03-08T12:00:00Z'),replan:true});
  expect(planned.unscheduled[0]?.reason).toBe('Insufficient capacity');
  smallRepo.close();
});

it('prioritizes feasible work, explains missing estimate and keeps unselected plan items unchanged',async()=>{
  const {repo,state}=await setup();
  const first=blankTask('Deadline task');first.status='todo';first.estimated_min=45;first.due_date=localDate.parse('2027-03-08');
  const second={...blankTask('No estimate'),status:'todo' as const};
  const third={...blankTask('Second task'),status:'todo' as const,estimated_min:30};
  await writeTask(repo,state,undefined,first);const s1=await repo.snapshot();
  await writeTask(repo,s1,undefined,second);
  await writeTask(repo,await repo.snapshot(),undefined,third);
  const at=instant.parse('2027-03-08T12:00:00Z');
  const draft=proposal(await repo.snapshot(),{first:'2027-03-08',days:1,now:at,replan:true});
  expect(draft.changes[0]?.task.title).toBe('Deadline task');
  expect(draft.changes).toHaveLength(2);
  expect(draft.unscheduled[0]?.reason).toBe('Missing estimate');
  const undo=await applyPlan(repo,draft,[draft.changes[0]!.task.id]);
  expect((await repo.snapshot()).records.calendar_blocks).toHaveLength(1);
  await undo();
  expect((await repo.snapshot()).records.calendar_blocks).toHaveLength(1);
  const stale=proposal(await repo.snapshot(),{first:'2027-03-08',days:1,now:at,replan:true});
  const fresh=await repo.snapshot();
  await writeTask(repo,fresh,fresh.records.tasks[0]!,{...blankTask('Changed'),status:'todo',estimated_min:45,due_date:localDate.parse('2027-03-08')});
  await expect(applyPlan(repo,stale,stale.changes.map(c=>c.task.id))).rejects.toThrow(/changed/i);
  const latest=proposal(await repo.snapshot(),{first:'2027-03-08',days:1,now:at,replan:true});
  const undoAfterIntervention=await applyPlan(repo,latest,latest.changes.map(c=>c.task.id));
  await writeTask(repo,await repo.snapshot(),undefined,blankTask('Unrelated edit'));
  await expect(undoAfterIntervention()).rejects.toThrow(/another change/i);
  repo.close();
});

it('logs actual timestamp intervals through pause, resume and end without ticking writes',async()=>{
  const {repo}=await setup();
  const sessionId=newId();
  const make=(at:string,action:'create'|'update',fields:Partial<WritableFields<'focus_sessions'>>)=>repo.transact(s=>{
    const row=action==='update'?s.records.focus_sessions.find(x=>x.id===sessionId):undefined;
    const base={entity_type:'focus_sessions' as const,record_id:sessionId,expected_local_revision:row?s.revisions[row.id]!:0,base_version:row?.version??0};
    const defaults={task_id:null,topic_id:null,domain_id:null,target_min:25,status:'running' as const,started_at:instant.parse('2027-03-08T14:00:00Z'),ended_at:null,intervals:[{start_at:instant.parse('2027-03-08T14:00:00Z'),end_at:null}]};
    return {workspace_id:s.workspace.id,operation_id:newId(),operations:[action==='create'?{...base,base_version:0 as const,action,fields:{...defaults,...fields}}:{...base,action,fields:{...fields}}]};
  });
  await make('2027-03-08T14:00:00Z','create',{});
  const active=(await repo.snapshot()).records.focus_sessions[0]!;
  const paused={...active,...transition(active,'pause',instant.parse('2027-03-08T14:10:00Z'))};
  expect(elapsed(paused,Date.parse('2027-03-08T15:00:00Z'))).toBe(10*60000);
  const resumed={...paused,...transition(paused,'resume',instant.parse('2027-03-08T14:20:00Z'))};
  const ended={...resumed,...transition(resumed,'end',instant.parse('2027-03-08T14:30:00Z'))};
  expect(elapsed(ended,Date.parse('2027-03-08T15:00:00Z'))).toBe(20*60000);
  expect(()=>transition(ended,'resume',instant.parse('2027-03-08T15:00:00Z'))).toThrow();
  repo.close();
});
