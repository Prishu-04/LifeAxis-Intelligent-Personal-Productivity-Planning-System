import { expect,it } from 'vitest';
import 'fake-indexeddb/auto';
import { Temporal } from '@js-temporal/polyfill';
import { validateLinks,type Snapshot } from '../../src/domain/archive';
import { columns,initialWorkspace } from '../../src/features/local/service';
import { parseStudySource } from '../../src/domain/study-import';
import { attendanceSummary } from '../../src/domain/university';
import { LocalRepository } from '../../src/lib/repository';
import { uuid,type UUID } from '../../src/domain/ids';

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
  const parsed=parseStudySource('synthetic-large.json',JSON.stringify({version:1,kind:'study',roadmaps}));
  expect(parsed.kind).toBe('study');
  expect(parsed.roadmaps).toHaveLength(49);
  expect(parsed.roadmaps?.reduce((n,r)=>n+r.modules.length,0)).toBe(14);
  expect(parsed.roadmaps?.reduce((n,r)=>n+r.modules.reduce((m,x)=>m+x.topics.length,0),0)).toBe(979);
  expect(parsed.roadmaps?.[0]?.modules[0]?.topics[0]?.title).toBe('Synthetic topic 0-0');
  expect(parsed.roadmaps?.[0]?.modules[0]?.topics[19]?.title).toBe('Synthetic topic 0-19');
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
  await repo.transact(s=>({workspace_id:s.workspace.id,operation_id:id(),operations:[{entity_type:'study_topics',record_id:topic.id,expected_local_revision:s.revisions[topic.id]!,base_version:topic.version,action:'update',fields:{status:'learning',evidence:'User authored evidence',mastered_at:null}}]}));
  const again=await previewImport(repo,'topics.csv','a'.repeat(64),source);
  expect(again.duplicates).toBe(3);
  expect(again.counts).toEqual({});
  await commitImport(repo,again);
  const after=await repo.snapshot();
  expect(after.records.study_topics).toHaveLength(1);
  expect(after.records.study_topics[0]?.status).toBe('learning');
  expect(after.records.study_topics[0]?.evidence).toBe('User authored evidence');
  repo.close();
});
