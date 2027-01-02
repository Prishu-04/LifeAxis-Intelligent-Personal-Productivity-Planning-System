import { exportBackup } from '../../domain/archive';
import { sourceSchema,type Source } from '../../domain/study-import';
import type { Mutation } from '../../domain/ports';
import type { UUID } from '../../domain/ids';
import type { LocalRepository,State } from '../../lib/repository';
import { batch,base } from './planning';
import { columns,newId,now } from './service';
import { Temporal } from '@js-temporal/polyfill';
import { blankTask,deadline } from '../../domain/planner';
import { instant } from '../../domain/time';
import { dayOf,events,reserves } from '../../domain/recurrence';
import { windows } from '../../domain/schedule';
import type { WritableFields } from '../../domain/entities';
import type { LocalDate } from '../../domain/time';

export function timedWork(state:State,title:string,id:UUID,start:string,end:string):WritableFields<'calendar_blocks'>{
  if(Date.parse(start)>=Date.parse(end))throw Error('End time must follow start time.');
  const zone=state.workspace.timezone;
  if(events(state,Date.parse(start),Date.parse(end)).some(e=>reserves(e.block)))throw Error(`Calendar conflict for ${title}. Choose another time.`);
  for(let day=dayOf(Date.parse(start),zone);day.toZonedDateTime(zone).epochMilliseconds<Date.parse(end);day=day.add({days:1})){
    if(windows(state,day).protectedTime.some(w=>w.start<Date.parse(end)&&w.end>Date.parse(start))) throw Error('Calendar conflict with protected time. Choose another slot.');
  }
  return {title,task_id:id,start_at:instant.parse(start),end_at:instant.parse(end),all_day:false,start_date:null,end_date:null,kind:'flexible',status:'planned',timezone:state.workspace.timezone,domain_id:null,course_id:null,rule_id:null,occurrence_key:null,energy_demand:'normal',notes:null};
}

export function addWork(repo:LocalRepository,input:{title:string;date:LocalDate;start:string;minutes:number;category:string;notes:string;topic?:UUID}){
  return repo.transact(s=>{
    const zone=s.workspace.timezone,task=base(s,'tasks');
    const start=input.start?deadline(input.date,input.start,zone).due_at:null;
    const tags=[input.category,...(input.topic?[`topic:${input.topic}`]:[])];
    const ops:Mutation[]=[{...task,action:'create',base_version:0,fields:{...blankTask(input.title),tags,status:'todo',due_date:input.date,description:input.notes||null,estimated_min:input.minutes}}];
      if(start){
        const end=Temporal.Instant.from(start).add({minutes:input.minutes}).toString();
      ops.push({...base(s,'calendar_blocks'),action:'create',base_version:0,fields:timedWork(s,input.title,task.record_id,start,end)});
    }
    return batch(s,ops);
  });
}

type Kind='roadmaps'|'study_modules'|'study_topics'|'semesters'|'courses'|'tasks';
export type ImportDraft={source:Source;checksum:string;filename:string;recovery:string;revision:number;counts:Record<string,number>;duplicates:number;errors:string[]};
const revision=(s:State)=>Object.values(s.revisions).reduce((n,x)=>n+x,0);
function records(source:Source,zone:string) {
  const data:{kind:Kind;key:string;title:string;parent?:string;timed?:{start:string;end:string};fields:Record<string,unknown>}[]=[];
  if(source.kind==='schedule') for(const [index,item] of (source.schedule??[]).entries()) {
    const key=item.source_key??`schedule/${item.date}/${index}/${item.title}`;
    const start=item.start_time?deadline(item.date,item.start_time,zone).due_at:null;
    const end=item.end_time?deadline(item.date,item.end_time,zone).due_at:null;
    const midnight=Temporal.PlainDate.from(item.date).toZonedDateTime(zone).toInstant();
    data.push({kind:'tasks',key,title:item.title,timed:start&&end?{start,end}:undefined,
      fields:{...blankTask(item.title),sort_order:index,description:item.description??null,status:'todo',
        estimated_min:item.duration_min??(start&&end?(Date.parse(end)-Date.parse(start))/60000:null),
        earliest_at:instant.parse(midnight.toString()),due_date:item.date,tags:item.category?[item.category.toLowerCase()]:[]}});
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
    {kind:'semesters',rows:state.records.semesters},{kind:'courses',rows:state.records.courses},{kind:'tasks',rows:state.records.tasks},
  ];
  for(const list of lists) for(const r of list.rows) if(!('deleted_at' in r)||!r.deleted_at) {
    const source=r.source_key??(list.kind==='semesters'?`semester/${r.academic_year}/${r.term}/${r.title}`:list.kind==='courses'?`course/${r.code}`:null);
    if(source)map.set(keyOf(list.kind,source),r.id);
  }
  for(const k of state.records.import_keys) if(k.source_kind==='study_source') map.set(keyOf(k.entity_type as Kind,k.external_key),k.entity_id);
  return map;
}
export async function previewImport(repo:LocalRepository,filename:string,checksum:string,source:Source):Promise<ImportDraft> {
  source=sourceSchema.parse(source);
  const state=await repo.snapshot();
  const backup=await exportBackup({workspace:state.workspace,records:state.records},newId(),now());
  const values=records(source,state.workspace.timezone),known=existingMap(state),counts:Record<string,number>={};let duplicates=0;
  for(const row of values) {
    const key=keyOf(row.kind,row.key);
    if(known.has(key))duplicates++;
    else {if(row.timed)counts.calendar_blocks=(counts.calendar_blocks??0)+1;known.set(key,newId());counts[row.kind]=(counts[row.kind]??0)+1;}
  }
  const errors:string[]=[];
  const existing=existingMap(state);
  const slots=values.filter(row=>row.timed&&!existing.has(keyOf(row.kind,row.key))).sort((a,b)=>Date.parse(a.timed!.start)-Date.parse(b.timed!.start));
  for(const [i,row] of slots.entries()){
    const {start,end}=row.timed!;
    if(i&&Date.parse(slots[i-1]!.timed!.end)>Date.parse(start)){errors.push(`Overlapping time ranges near ${row.title}. Correct the file and retry.`);break;}
    try{timedWork(state,row.title,newId(),start,end);}catch(e){errors.push(e instanceof Error?e.message:'Invalid calendar time.');break;}
  }
  return {source,checksum,filename,recovery:backup,revision:revision(state),counts,duplicates,errors};
}
export async function commitImport(repo:LocalRepository,draft:ImportDraft) {
  if(draft.errors.length)throw Error(draft.errors[0]);
  return repo.transact(s=>{
    if(revision(s)!==draft.revision)throw Error('Workspace changed after preview. Reload and review the import again.');
    const source=sourceSchema.parse(draft.source),values=records(source,s.workspace.timezone),known=existingMap(s);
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
      ops.push({...importKey,action:'create',base_version:0,fields:{source_kind:'study_source',external_key:row.key,entity_type:row.kind,entity_id:recordId,import_run_id:runId}} as Mutation);
      if(row.timed) ops.push({...base(s,'calendar_blocks'),action:'create',base_version:0,fields:timedWork(s,row.title,recordId,row.timed.start,row.timed.end)});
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
    ops.push({...base(s,'import_runs'),record_id:runId,action:'create',base_version:0,fields:{source_kind:'study_source',source_checksum:draft.checksum,
      started_at:run.created_at,completed_at:now(),status:'committed',summary:{...draft.counts,...Object.fromEntries(Object.entries(source.day_labels??{}).map(([date,label])=>[`day/${date}`,label]))}}} as Mutation);
    if(!ops.length)throw Error('Nothing to import.');
    return batch(s,ops);
  });
}
