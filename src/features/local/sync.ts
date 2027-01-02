import { z } from 'zod';
import { paginate,parseRow,pullPage,receipt,reconstruct,type Item,type Remote } from '../../domain/sync';
import type { UUID } from '../../domain/ids';
import { LocalRepository } from '../../lib/repository';
import { activate,now } from './service';

export class CloudError extends Error {}
export async function request(path:string,owner?:UUID,payload?:unknown,retry=true):Promise<unknown>{
  const res=await fetch(`/api/v1/${path}`,{method:payload?'POST':'GET',cache:'no-store',signal:AbortSignal.timeout(45000),
    headers:{'Content-Type':'application/json','X-LifeAxis':'1',...(owner?{'X-LifeAxis-Account':owner}:{})},body:JSON.stringify(payload)});
  if(res.status===401&&retry&&!path.startsWith('auth/')){
    await request('auth/refresh',undefined,{},false);return request(path,owner,payload,false);
  }
  const json=await res.json();
  if(!res.ok)throw new CloudError(json.error?.code??'SYNC_UNAVAILABLE');
  return json.data;
}
async function pull(id:UUID,owner:UUID,after:string){
  const changes:Remote[]=[];
  for(;;){
    const page=pullPage.parse(await request(`workspaces/${id}/sync/pull?after=${encodeURIComponent(after)}`,owner));
    if(page.has_more&&(!page.changes.length||page.next_cursor===after))throw Error('Invalid page');
    changes.push(...page.changes);after=page.next_cursor;
    if(!page.has_more)return {changes,cursor:after};
  }
}
export async function download(id:UUID,owner:UUID){
  const {changes,cursor}=await pull(id,owner,'');
  const rows=new Map<UUID,Item>();
  for(const c of changes)rows.set(c.record_id,{entity_type:c.entity_type,row:parseRow(c.entity_type,c.record,c.record_id,id)});
  const snapshot=reconstruct(rows.values());
  const repo=new LocalRepository(id,{now});
  try{await repo.initialize(snapshot,{owner,cursor});await activate(snapshot.workspace);}finally{repo.close();}
}
export async function synchronize(repo:LocalRepository,owner:UUID){
  const id=repo.workspace_id;
  const {meta}=await repo.syncHead(owner);
  if(meta.conflicts.length)return false;
  if(!meta.cursor)await request('workspaces',owner,{id,consent:true});
  for(;;){
    const {head,meta}=await repo.syncHead(owner);
    if(!head){
      const {changes}=await pull(id,owner,meta.cursor);
      const applied=await repo.receive(owner,meta.cursor,changes);
      if(applied)await activate((await repo.snapshot()).workspace,false);
      return applied;
    }
    try{
      for(const page of paginate(head)){
        const response=await request(`workspaces/${id}/sync/push`,owner,page);
        const result=receipt.safeParse(response);
        if(result.success&&result.data.batch_id===head.batch_id&&result.data.count===head.operations.length){await repo.acknowledge(owner,head);break;}
        if(page.page+1===page.pages||!z.object({staged:z.literal(page.page)}).safeParse(response).success)throw Error('Missing receipt');
      }
    }catch(e){
      if(!(e instanceof CloudError)||!['VERSION_CONFLICT','SCHEDULE_CONFLICT'].includes(e.message))throw e;
      const {changes}=await pull(id,owner,meta.cursor);
      if(await repo.receive(owner,meta.cursor,changes))throw e;
      return false;
    }
  }
}
