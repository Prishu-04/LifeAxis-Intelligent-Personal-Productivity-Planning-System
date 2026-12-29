import type { EntityMap, RecordType, WritableFields } from '../../domain/entities';
import { blockFields } from '../../domain/entities';
import type { UUID } from '../../domain/ids';
import type { Mutation, LocalCommandBatch } from '../../domain/ports';
import { schedule, type Request } from '../../domain/schedule';
import { span } from '../../domain/recurrence';
import type { LocalRepository, State } from '../../lib/repository';
import { newId } from './service';

export function batch(state:State,ops:Mutation[]):LocalCommandBatch {
  const [first,...rest]=ops;
  if(!first) throw Error('Select at least one change.');
  return {workspace_id:state.workspace.id,operation_id:newId(),operations:[first,...rest]};
}
export function base<K extends RecordType>(state:State,entity_type:K,row?:EntityMap[K]):Extract<Mutation,{entity_type:K}> {
  return {entity_type,record_id:row?.id??newId(),expected_local_revision:row?state.revisions[row.id]!:0,base_version:row?.version??0};
}
const stamp=(s:State)=>Object.values(s.revisions).reduce((sum,n)=>sum+n,0);
export function proposal(state:State,input:Request) {
  return {...schedule(state,input),workspace:state.workspace.id,revision:stamp(state)};
}
export async function applyPlan(repo:LocalRepository,preview:ReturnType<typeof proposal>,selection:UUID[]) {
  const id=newId();
  let revision=0;
  await repo.transact((s,at)=>{
    const fresh=proposal(s,preview.request);
    if(JSON.stringify(fresh)!==JSON.stringify(preview)||Date.parse(at)<Date.parse(preview.request.now)) throw Error('Plan changed. Generate a new preview.');
    const ops:Mutation[]=[];
    const entries:WritableFields<'plan_changes'>['entries']=[];
    for(const change of fresh.changes.filter(c=>selection.includes(c.task.id))) {
      for(let i=0;i<Math.max(change.previous.length,change.next.length);i++) {
        const old=change.previous[i],next=change.next[i]??null;
        const previous=old?blockFields.strip().parse(old):null;
        for(const b of [previous,next]) if(b && (b.status!=='planned'||b.kind!=='flexible'||span(b,s.workspace.timezone).start<=Date.parse(at))) throw Error('Block already started or locked. Refresh the plan.');
        const info=base(s,'calendar_blocks',old);
        entries.push({block_id:info.record_id,previous,next,result_version:info.expected_local_revision+1});
        ops.push(!next?{...info,action:'delete'}:old?{...info,action:'update',fields:next}:{...info,base_version:0,action:'create',fields:next});
      }
    }
    if(!entries.length||entries.length>500) throw Error('Choose between 1 and 500 block changes.');
    ops.push({...base(s,'plan_changes'),record_id:id,base_version:0,action:'create',fields:{proposal_id:id,applied_at:at,entries,undone_at:null}});
    revision=stamp(s)+ops.length;
    return batch(s,ops);
  });
  return ()=>repo.transact((s,at)=>{
    const log=s.records.plan_changes.find(r=>r.id===id&&!r.deleted_at&&!r.undone_at);
    if(!log || stamp(s)!==revision) throw Error('Cannot undo after another change.');
    const ops:Mutation[]=log.entries.map(entry=>{
      const row=s.records.calendar_blocks.find(b=>b.id===entry.block_id);
      if(!row || s.revisions[row.id]!==entry.result_version || [entry.previous,entry.next].some(b=>b && span(b,s.workspace.timezone).start<=Date.parse(at))) throw Error('Cannot undo a started or changed block.');
      const info=base(s,'calendar_blocks',row);
      return !entry.previous?{...info,action:'delete'}:!entry.next?{...info,action:'restore'}:{...info,action:'update',fields:entry.previous};
    });
    ops.push({...base(s,'plan_changes',log),action:'update',fields:{undone_at:at}});
    return batch(s,ops);
  });
}
