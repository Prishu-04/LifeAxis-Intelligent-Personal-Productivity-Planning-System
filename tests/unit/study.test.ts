import { expect,it } from 'vitest';
import 'fake-indexeddb/auto';
import { Temporal } from '@js-temporal/polyfill';
import { validateLinks,type Snapshot } from '../../src/domain/archive';
import { columns,initialWorkspace } from '../../src/features/local/service';
import { parseStudySource } from '../../src/domain/study-import';
import { attendanceSummary } from '../../src/domain/university';
import { LocalRepository } from '../../src/lib/repository';
import { uuid,type UUID } from '../../src/domain/ids';
import { entitySchemas } from '../../src/domain/entities';
import { instant } from '../../src/domain/time';
import { webcrypto } from 'node:crypto';
import { phase3RecordsSchema,previewRestore } from '../../src/domain/archive';
import { workspaceSchema } from '../../src/domain/entities';
import { events,conflicts } from '../../src/domain/recurrence';
import { blankTask } from '../../src/domain/planner';
import {addWork,previewImport,commitImport} from '../../src/features/local/import';
import {localDate} from '../../src/domain/time';

it('imports date-only targets and linked timed work atomically in workspace time',async()=>{
  const data=fixture();data.workspace.timezone='America/New_York';
  const repo=new LocalRepository(data.workspace.id,{now:()=>instant.parse('2027-01-01T00:00:00Z')});
  await repo.initialize(data);
  try{
    const source=parseStudySource('a.csv','title,date,start_time,end_time,category\nDraft,2027-01-02,,,Notes\nReview,2027-01-02,09:00,09:45,Reading');
    const preview=()=>previewImport(repo,'a.csv','a'.repeat(64),source);
    const draft=await preview();expect((await repo.snapshot()).records.tasks).toHaveLength(0);
    await commitImport(repo,draft);
    const {tasks,calendar_blocks}= (await repo.snapshot()).records;
    expect(tasks).toHaveLength(2);expect(calendar_blocks).toHaveLength(1);
    expect(calendar_blocks[0]?.task_id).toBe(tasks.find(t=>t.title==='Review')?.id);
    expect(Date.parse(calendar_blocks[0]!.start_at!)).toBe(Date.parse('2027-01-02T14:00:00Z'));
    expect((await preview()).duplicates).toBe(2);
    await expect(commitImport(repo,draft)).rejects.toThrow(/changed/);
    await expect(addWork(repo,{title:'Conflict',date:localDate.parse('2027-01-02'),start:'09:15',minutes:45,category:'Notes',notes:''})).rejects.toThrow(/conflict/);
    expect((await repo.snapshot()).records.tasks).toHaveLength(2);
  }finally{repo.close();}
});

it('reads daily track details and rejects incomplete time ranges',()=>{
  const html='<table><thead><tr><th>Date</th><th>Lab</th></tr></thead><tbody><tr id="r2027-01-03"><td><label><input type="checkbox"><b>Test</b></label><details><p>Notes &amp; results</p><script>throw Error()</script></details></td></tr></tbody></table>';
  expect(parseStudySource('plan.html',html).schedule).toMatchObject([{title:'Test',category:'Lab',description:'Notes & results',date:'2027-01-03'}]);
  expect(()=>parseStudySource('x.csv','title,date,start\nRead,2027-01-03,09:00')).toThrow();
  const inline=html.replace('<td>','<th>3 Jan<small>Sun</small><small>Assessment</small></th><td>').replace(/<details>.*<\/details>/,'Run a sample');
  const parsed=parseStudySource('inline.html',inline);
  expect(parsed.day_labels).toEqual({'2027-01-03':'Assessment'});
  expect(parsed.schedule?.[0]?.description).toBe('Run a sample');
});

let sequence=0;
const id=():UUID=>uuid.parse(`10000000-0000-4000-8000-${String(++sequence).padStart(12,'0')}`);
function fixture():Snapshot {
  const state=initialWorkspace();state.records.domains=[];state.workspace.settings.mode_weights={};
  return state;
}
function masteryFixture():Snapshot {
  const state=fixture(),roadmapId=id(),moduleId=id(),topicId=id();
  state.records.roadmaps=[{...columns(state.workspace.id),id:roadmapId,title:'Synthetic',domain_id:null,description:null,start_date:null,end_date:null,source_key:'fixture/roadmap'}];
  state.records.study_modules=[{...columns(state.workspace.id),id:moduleId,roadmap_id:roadmapId,title:'Module',description:null,sort_order:0,start_date:null,end_date:null,source_key:'fixture/module'}];
  state.records.study_topics=[{...columns(state.workspace.id),id:topicId,module_id:moduleId,title:'Topic',description:null,sort_order:0,source_key:'fixture/topic',status:'mastered',difficulty:null,estimated_min:null,target_start:null,target_end:null,next_review:null,resources:[],evidence:'A meaningful reflection about what I learned and where I used it.',mastered_at:'2027-01-01T00:00:00.000Z' as never}];
  return state;
}
it('rejects prerequisite cycles and mastery without independent evidence',()=>{
  const data=masteryFixture();
  expect(entitySchemas.study_topics.parse({...data.records.study_topics[0]!,status:'revision',mastered_at:null}).status).toBe('revision');
  expect(()=>validateLinks(data)).toThrow(/mastery needs/i);
  const t=data.records.study_topics[0]!;
  data.records.study_attempts=[{...columns(data.workspace.id),topic_id:t.id,kind:'dsa',source:'Synthetic exercise',occurred_at:'2027-01-02T00:00:00.000Z' as never,duration_min:20,result:'solved',independent:true,questions_attempted:null,correct:null,marks:null,maximum_marks:null,complexity:'O(n)',notes:'Independently derived the solution, tested edge cases, and explained the time and space tradeoffs.'}];
  const other={...t,id:id(),source_key:'fixture/other',status:'not_started' as const,mastered_at:null,evidence:null};
  data.records.study_topics.push(other);
  data.records.topic_prerequisites=[{...columns(data.workspace.id),topic_id:t.id,prerequisite_topic_id:other.id},{...columns(data.workspace.id),topic_id:other.id,prerequisite_topic_id:t.id}];
  expect(()=>validateLinks(data)).toThrow(/cycle/i);
});

it('requires explicit attendance denominator and excludes excused sessions',()=>{
  const rows=[
    {...columns('20000000-0000-4000-8000-000000000001' as never),course_id:id(),occurred_on:'2027-01-01' as never,status:'present' as const,scheduled_min:60,notes:null},
    {...columns('20000000-0000-4000-8000-000000000001' as never),course_id:id(),occurred_on:'2027-01-02' as never,status:'absent' as const,scheduled_min:60,notes:null},
    {...columns('20000000-0000-4000-8000-000000000001' as never),course_id:id(),occurred_on:'2027-01-03' as never,status:'excused' as const,scheduled_min:60,notes:null},
  ];
  expect(attendanceSummary(rows)).toEqual({present:1,total:2,percent:50});
  expect(attendanceSummary([])).toEqual({present:0,total:0,percent:null});
});

it('ignores scripts, handlers and JavaScript URLs in passive HTML import',()=>{
  const source=parseStudySource('plan.html',`<script>window.pwned=true</script><section id="synthetic"><h1>Fixture roadmap</h1><article id="m"><h2>Module</h2><ul><li onclick="alert(1)">Topic A</li><li><a href="javascript:alert(2)">Topic B</a></li></ul></article></section>`);
  expect(source.kind).toBe('study');
  expect(source.roadmaps?.[0]?.modules[0]?.topics.map(t=>t.title)).toEqual(['Topic A','Topic B']);
  expect(JSON.stringify(source)).not.toMatch(/alert|onclick|script/i);
});

it('parses a labeled large roadmap fixture without changing its source order',()=>{
  let next=0;
  const roadmaps=Array.from({length:49},(_,d)=>({source_key:`synthetic/domain/${d}`,title:`Synthetic domain ${d}`,modules:d<14?[{source_key:`synthetic/module/${d}`,title:`Synthetic system module ${d}`,topics:Array.from({length:d<13?70:69},()=>{const index=next++;return {source_key:`synthetic/topic/${index}`,title:`Synthetic AI topic ${index}`};})}]:[]}));
  const started=performance.now();
  const parsed=parseStudySource('synthetic-large.json',JSON.stringify({version:1,kind:'study',roadmaps}));
  expect(performance.now()-started).toBeLessThan(5000);
  expect(parsed.kind).toBe('study');
  expect(parsed.roadmaps).toHaveLength(49);
  expect(parsed.roadmaps?.reduce((n,r)=>n+r.modules.length,0)).toBe(14);
  expect(parsed.roadmaps?.reduce((n,r)=>n+r.modules.reduce((m,x)=>m+x.topics.length,0),0)).toBe(979);
  expect(parsed.roadmaps?.[0]?.modules[0]?.topics[0]?.title).toBe('Synthetic AI topic 0');
  expect(parsed.roadmaps?.[0]?.modules[0]?.topics[19]?.title).toBe('Synthetic AI topic 19');
});

it('deduplicates repeated imports without overwriting mastery',async()=>{
  const data=fixture();const repo=new LocalRepository(data.workspace.id,{now:()=>Temporal.Instant.from('2027-01-01T00:00:00Z').toString() as never});
  await repo.initialize(data);
  const {previewImport,commitImport}=await import('../../src/features/local/import');
  const source=parseStudySource('topics.csv','domain,module,topic,source_key\nSynthetic,Module,One,fixture/one');
  const draft=await previewImport(repo,'topics.csv','a'.repeat(64),source);
  await commitImport(repo,draft);
  const first=await repo.snapshot();
  const topic=first.records.study_topics[0]!;
  const reflection='User-authored mastery evidence from an independent novel problem, with assumptions and validation explained.';
  await repo.transact(s=>({workspace_id:s.workspace.id,operation_id:id(),operations:[
    {entity_type:'study_topics',record_id:topic.id,expected_local_revision:s.revisions[topic.id]!,base_version:topic.version,action:'update',fields:{status:'mastered',evidence:reflection,mastered_at:instant.parse('2027-01-01T00:00:00Z')}},
    {entity_type:'study_attempts',record_id:id(),expected_local_revision:0,base_version:0,action:'create',fields:{topic_id:topic.id,kind:'dsa',source:'Synthetic practice',occurred_at:instant.parse('2027-01-01T00:00:00Z'),duration_min:30,result:'solved',independent:true,questions_attempted:1,correct:1,marks:0,maximum_marks:1,complexity:'O(n)',notes:reflection}},
  ]}));
  const again=await previewImport(repo,'topics.csv','a'.repeat(64),source);
  expect(again.duplicates).toBe(3);
  expect(again.counts).toEqual({});
  await commitImport(repo,again);
  const after=await repo.snapshot();
  expect(after.records.study_topics).toHaveLength(1);
  expect(after.records.study_topics[0]?.status).toBe('mastered');
  expect(after.records.study_topics[0]?.evidence).toBe(reflection);
  repo.close();
});

it('keeps mock accuracy unavailable without a known nonzero attempted count and accepts negative marks',()=>{
  const common={...columns(fixture().workspace.id),kind:'gate_da' as const,title:'Synthetic mock',occurred_at:instant.parse('2027-01-01T00:00:00Z'),duration_min:180,marks:-1.25,maximum_marks:100,topic_gaps:[],negative_marking:true,source:'Synthetic fixture',notes:null};
  expect(entitySchemas.mock_tests.parse({...common,questions_attempted:null,correct:null}).questions_attempted).toBeNull();
  expect(entitySchemas.mock_tests.parse({...common,questions_attempted:0,correct:0}).correct).toBe(0);
  expect(()=>entitySchemas.mock_tests.parse({...common,questions_attempted:2,correct:null})).toThrow();
});

it('reports overlapping recurring fixed classes without changing either commitment',()=>{
  const state=fixture();
  const make=(title:string)=>({...columns(state.workspace.id),title,timezone:state.workspace.timezone,dtstart_local:'2027-01-04T09:00',duration_min:60,rule:'FREQ=WEEKLY;COUNT=2',kind:'fixed' as const,domain_id:null,course_id:null,task_id:null,until_date:null});
  state.records.recurrence_rules=[make('Synthetic lecture'),make('Synthetic lab')];
  const before=structuredClone(state.records.recurrence_rules);
  const overlap=conflicts(events(state,Date.parse('2027-01-04T00:00:00Z'),Date.parse('2027-01-20T00:00:00Z')));
  expect(overlap.size).toBe(4);
  expect(state.records.recurrence_rules).toEqual(before);
});

it('normalizes a checksum-valid Phase 03 archive to Phase 04 collections',async()=>{
  const state=fixture();
  const records={domains:state.records.domains,tasks:state.records.tasks,availability_windows:state.records.availability_windows,calendar_blocks:state.records.calendar_blocks,
    import_runs:state.records.import_runs,import_keys:state.records.import_keys,recurrence_rules:state.records.recurrence_rules,recurrence_exceptions:state.records.recurrence_exceptions,
    planner_checkins:state.records.planner_checkins,plan_changes:state.records.plan_changes,focus_sessions:state.records.focus_sessions,roadmaps:state.records.roadmaps,
    study_modules:state.records.study_modules,study_topics:state.records.study_topics};
  const payload={workspace:workspaceSchema.parse(state.workspace),records:phase3RecordsSchema.parse(records),schemaVersion:2,exportId:id(),exportedAt:instant.parse('2027-01-01T00:00:00Z')};
  const digest=new Uint8Array(await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(payload))));
  const hash=[...digest].map(n=>n.toString(16).padStart(2,'0')).join('');
  const restored=await previewRestore(JSON.stringify({...payload,checksum:hash}));
  expect(restored.schemaVersion).toBe(4);
  expect(restored.workspace.settings.study_daily_budget_min).toBe(180);
  expect(restored.records.study_attempts).toEqual([]);
  expect(restored.records.attendance).toEqual([]);
});

it('rejects circular goal ancestry, duplicate date snapshots and cross-workspace links',()=>{
  const state=fixture(),a=id(),b=id();
  const goal=(goalId:UUID,parent:UUID|null,title:string)=>({...columns(state.workspace.id),id:goalId,parent_goal_id:parent,domain_id:null,title,period:'year' as const,status:'active' as const,metric_unit:'papers',target_value:2,start_date:null,due_date:null,notes:null});
  state.records.goals=[goal(a,b,'Synthetic parent'),goal(b,a,'Synthetic child')];
  expect(()=>validateLinks(state)).toThrow(/cycle/i);
  state.records.goals=[goal(a,null,'Synthetic goal')];
  const checkin=(local_date:string,value:number|null)=>({...columns(state.workspace.id),goal_id:a,local_date:local_date as never,value,note:null});
  state.records.goal_checkins=[checkin('2027-01-01',2),checkin('2027-01-01',3)];
  expect(()=>validateLinks(state)).toThrow(/one check-in/i);
  state.records.goal_checkins=[];
  state.records.entity_links=[{...columns(state.workspace.id),from_type:'goals',from_id:a,to_type:'tasks',to_id:id(),relation:'supports'}];
  expect(()=>validateLinks(state)).toThrow(/entity link/i);
  const foreignId=id(),foreignWorkspace=uuid.parse('20000000-0000-4000-8000-000000000001');
  state.records.tasks=[{...columns(foreignWorkspace),...blankTask('Foreign workspace task'),id:foreignId}];
  state.records.entity_links=[{...columns(state.workspace.id),from_type:'goals',from_id:a,to_type:'tasks',to_id:foreignId,relation:'supports'}];
  expect(()=>validateLinks(state)).toThrow(/incorrect workspace/i);
});

it('validates goal and project date ranges and restricts reference URLs to HTTP(S)',()=>{
  const state=fixture(),base=columns(state.workspace.id);
  const goal={...base,parent_goal_id:null,domain_id:null,title:'Synthetic goal',period:'quarter',status:'active',metric_unit:'reviews',target_value:3,start_date:'2027-03-01',due_date:'2027-02-28',notes:null};
  const project={...base,title:'Synthetic project',description:null,status:'planned',domain_id:null,repo_url:'javascript:alert(1)',doc_url:null,start_date:null,due_date:null,blockers:null};
  expect(()=>entitySchemas.goals.parse(goal)).toThrow(/due date/i);
  expect(()=>entitySchemas.projects.parse(project)).toThrow();
});
