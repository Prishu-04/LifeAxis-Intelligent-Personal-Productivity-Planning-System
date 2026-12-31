import { exportBackup } from '../../domain/archive';
import { sourceSchema,type Source } from '../../domain/study-import';
import type { Mutation } from '../../domain/ports';
import type { UUID } from '../../domain/ids';
import type { LocalRepository,State } from '../../lib/repository';
import { batch,base } from './planning';
import { columns,newId,now } from './service';
import { Temporal } from '@js-temporal/polyfill';
import { blankTask,deadline } from '../../domain/planner';
import { instant,localDate } from '../../domain/time';

type Kind='roadmaps'|'study_modules'|'study_topics'|'semesters'|'courses'|'tasks'|'calendar_blocks';
export type ImportDraft={source:Source;checksum:string;filename:string;recovery:string;revision:number;counts:Record<string,number>;duplicates:number;errors:string[]};
const revision=(s:State)=>Object.values(s.revisions).reduce((n,x)=>n+x,0);
function records(source:Source) {
  const data:{kind:Kind;key:string;title:string;parent?:string;fields:Record<string,unknown>}[]=[];
  if(source.kind==='schedule') for(const [index,item] of (source.schedule??[]).entries()) {
    const key=item.source_key??`schedule/${item.date}/${index}/${item.title}`;
    const taskFields={...blankTask(item.title),description:item.description??null,status:'todo' as const,estimated_min:item.duration_min??null,
      due_date:localDate.parse(item.date),tags:item.category?[item.category.toLowerCase()]:[]};
    data.push({kind:'tasks',key,title:item.title,fields:taskFields as unknown as Record<string,unknown>});
    if(item.start_time&&item.end_time) {
      const zone='Asia/Kolkata';
      const start=Temporal.PlainDate.from(item.date).toPlainDateTime(item.start_time).toZonedDateTime(zone,{disambiguation:'reject'}).toInstant().toString();
      const end=Temporal.PlainDate.from(item.date).toPlainDateTime(item.end_time).toZonedDateTime(zone,{disambiguation:'reject'}).toInstant().toString();
      data.push({kind:'calendar_blocks',key:`${key}/calendar`,title:item.title,fields:{title:item.title,kind:'flexible',status:'planned',start_at:instant.parse(start),end_at:instant.parse(end),all_day:false,start_date:null,end_date:null,
        timezone:zone,domain_id:null,task_id:'',course_id:null,rule_id:null,occurrence_key:null,energy_demand:'normal',notes:item.description??null}});
    } else data.push({kind:'calendar_blocks',key:`${key}/calendar`,title:item.title,fields:{title:item.title,kind:'flexible',status:'planned',start_at:null,end_at:null,all_day:true,
      start_date:localDate.parse(item.date),end_date:localDate.parse(Temporal.PlainDate.from(item.date).add({days:1}).toString()),timezone:'Asia/Kolkata',domain_id:null,task_id:'',course_id:null,rule_id:null,occurrence_key:null,energy_demand:'normal',notes:item.description??null}});
  }
  if(source.kind==='study') for(const [ri,r] of (source.roadmaps??[]).entries()) {
    const rk=r.source_key??`roadmap/${ri}/${r.title}`;
    data.push({kind:'roadmaps',key:rk,title:r.title,fields:{title:r.title,domain_id:null,description:r.description??null,start_date:r.start_date??null,end_date:r.end_date??null,source_key:rk}});
    for(const [mi,m] of r.modules.entries()) {
      const mk=m.source_key??`${rk}/module/${mi}/${m.title}`;
      data.push({kind:'study_modules',key:mk,title:m.title,parent:rk,fields:{roadmap_id:'',title:m.title,description:m.description??null,sort_order:mi,start_date:m.start_date??null,end_date:m.end_date??null,source_key:mk}});
      for(const [ti,t] of m.topics.entries()) {
        const tk=t.source_key??`${mk}/topic/${ti}/${t.title}`;
        data.push({kind:'study_topics',key:tk,title:t.title,parent:mk,fields:{module_id:'',title:t.title,description:t.description??null,sort_order:ti,source_key:tk,
          status:t.status??'not_started',difficulty:null,estimated_min:t.duration_min??null,target_start:t.start_date??null,target_end:t.end_date??null,next_review:t.next_review??null,
          resources:t.resources??[],evidence:null,mastered_at:null}});
      }
    }
  }
  if(source.kind==='university'&&source.semester) {
    const s=source.semester;const sk=`semester/${s.academic_year}/${s.term}/${s.title}`;
    data.push({kind:'semesters',key:sk,title:s.title,fields:{title:s.title,academic_year:s.academic_year,term:s.term,start_date:s.start_date,end_date:s.end_date}});
    for(const [i,c] of s.courses.entries()) {
      const ck=c.source_key??`course/${c.code}/${i}`;
      data.push({kind:'courses',key:ck,title:c.title,parent:sk,fields:{semester_id:'',code:c.code,title:c.title,instructor:c.instructor??null,room:c.room??null,credits:c.credits??null}});
    }
  }
  return data;
}
function keyOf(kind:Kind,sourceKey:string) {return `${kind}/${sourceKey}`;}
function existingMap(state:State) {
  const map=new Map<string,UUID>();
  const lists:{kind:Kind;rows:readonly {id:UUID;source_key?:string|null;academic_year?:string;term?:string;title:string;code?:string}[]}[]=[
    {kind:'roadmaps',rows:state.records.roadmaps},{kind:'study_modules',rows:state.records.study_modules},{kind:'study_topics',rows:state.records.study_topics},
    {kind:'semesters',rows:state.records.semesters},{kind:'courses',rows:state.records.courses},{kind:'tasks',rows:state.records.tasks},{kind:'calendar_blocks',rows:state.records.calendar_blocks},
  ];
  for(const list of lists) for(const r of list.rows) if(!('deleted_at' in r)||!r.deleted_at) {
    const source=r.source_key??(list.kind==='semesters'?`semester/${r.academic_year}/${r.term}/${r.title}`:list.kind==='courses'?`course/${r.code}`:null);
    if(source)map.set(keyOf(list.kind,source),r.id);
  }
  for(const k of state.records.import_keys) if(k.source_kind==='study_source'||k.source_kind==='planner_source') map.set(keyOf(k.entity_type as Kind,k.external_key),k.entity_id);
  return map;
}
export async function previewImport(repo:LocalRepository,filename:string,checksum:string,source:Source):Promise<ImportDraft> {
  source=sourceSchema.parse(source);
  const state=await repo.snapshot();
  const backup=await exportBackup({workspace:state.workspace,records:state.records},newId(),now());
  const values=records(source),known=existingMap(state),counts:Record<string,number>={};let duplicates=0;
  for(const row of values) {
    const key=keyOf(row.kind,row.key);
    if(known.has(key))duplicates++;
    else {known.set(key,newId());counts[row.kind]=(counts[row.kind]??0)+1;}
  }
  return {source,checksum,filename,recovery:backup,revision:revision(state),counts,duplicates,errors:[],};
}
export async function commitImport(repo:LocalRepository,draft:ImportDraft) {
  return repo.transact(s=>{
    if(revision(s)!==draft.revision)throw Error('Workspace changed after preview. Reload and review the import again.');
    const source=sourceSchema.parse(draft.source),values=records(source),known=existingMap(s);
    const runId=newId(),mapping=new Map<string,UUID>(),ops:Mutation[]=[];
    for(const row of values) {
      const key=keyOf(row.kind,row.key);const old=mapping.get(key)??known.get(key);
      if(old){mapping.set(key,old);continue;}
      const columnsFor=columns(s.workspace.id),recordId=columnsFor.id;
      mapping.set(key,recordId);
      known.set(key,recordId);
      const fields={...row.fields,...(row.parent?row.kind==='study_modules'?{roadmap_id:''}:row.kind==='study_topics'?{module_id:''}:{semester_id:''}:{})} as Record<string,unknown>;
      if(row.kind==='study_modules')fields.roadmap_id=mapping.get(keyOf('roadmaps',row.parent!))??'';
      if(row.kind==='study_topics')fields.module_id=mapping.get(keyOf('study_modules',row.parent!))??'';
      if(row.kind==='courses')fields.semester_id=mapping.get(keyOf('semesters',row.parent!))??'';
      const info=base(s,row.kind);
      ops.push({...info,record_id:recordId,action:'create',base_version:0,fields} as Mutation);
      const importKey=base(s,'import_keys');
      ops.push({...importKey,action:'create',base_version:0,fields:{source_kind:source.kind==='schedule'?'planner_source':'study_source',external_key:row.key,entity_type:row.kind,entity_id:recordId,import_run_id:runId}} as Mutation);
    }
    if(source.kind==='schedule') {
      for(const item of source.schedule??[]) {
        const taskKey=item.source_key??`schedule/${item.date}/${(source.schedule??[]).indexOf(item)}/${item.title}`;
        const taskId=mapping.get(keyOf('tasks',taskKey));
        const blockId=mapping.get(keyOf('calendar_blocks',`${taskKey}/calendar`));
        if(taskId&&blockId) {
          const block=ops.find(op=>op.entity_type==='calendar_blocks'&&op.record_id===blockId);
          if(block) block.fields={...block.fields,task_id:taskId};
        }
      }
    }
    const topicMap=new Map<string,UUID>();
    for(const r of values.filter(x=>x.kind==='study_topics'))topicMap.set(r.key,mapping.get(keyOf('study_topics',r.key))!);
    const priorPairs=new Set(s.records.topic_prerequisites.filter(x=>!x.deleted_at).map(x=>`${x.topic_id}/${x.prerequisite_topic_id}`));
    for(const r of source.kind==='study'?(source.roadmaps??[]):[]) for(const m of r.modules) for(const t of m.topics) {
      const topicIndex=m.topics.indexOf(t);
      const moduleKey=m.source_key??`${r.source_key??`roadmap/${source.roadmaps?.indexOf(r)}/${r.title}`}/module/${r.modules.indexOf(m)}/${m.title}`;
      const sourceKey=t.source_key??`${moduleKey}/topic/${topicIndex}/${t.title}`;
      const own=topicMap.get(sourceKey);
      if(!own)continue;
      for(const prerequisite of t.prerequisites??[]) {
        const prior=topicMap.get(prerequisite);
        if(!prior||priorPairs.has(`${own}/${prior}`))continue;
        priorPairs.add(`${own}/${prior}`);
        const info=base(s,'topic_prerequisites');
        ops.push({...info,action:'create',base_version:0,fields:{topic_id:own,prerequisite_topic_id:prior}});
      }
    }
    const run=columns(s.workspace.id);
    ops.push({...base(s,'import_runs'),record_id:runId,action:'create',base_version:0,fields:{source_kind:source.kind==='schedule'?'planner_source':'study_source',source_checksum:draft.checksum,
      started_at:run.created_at,completed_at:now(),status:'committed',summary:Object.fromEntries(Object.entries(draft.counts).map(([k,v])=>[k,v]))}} as Mutation);
    if(!ops.length)throw Error('Nothing to import.');
    return batch(s,ops);
  });
}
