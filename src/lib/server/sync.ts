import { createHash } from 'node:crypto';
import postgres from 'postgres';
import { z } from 'zod';
import { uuid,type UUID } from '../../domain/ids';
import { instant } from '../../domain/time';
import { materialize,parseRow,pullPage,pushPage,receipt,reconstruct,syncType,type Item,type PushPage } from '../../domain/sync';
import { checkReservations } from '../../domain/calendar';

export class SyncError extends Error {
  constructor(readonly status:number,readonly code:string){super(code);}
}
const cursor=(id:UUID,seq:number)=>`${id}.${seq}`;
function position(id:UUID,after:string){
  if(!after)return 0;
  const n=Number(after.slice(id.length+1));
  if(!Number.isSafeInteger(n)||n<0||cursor(id,n)!==after)throw new SyncError(400,'INVALID_CURSOR');
  return n;
}
type Tx=postgres.TransactionSql;
async function authorize(tx:Tx,id:UUID,lock=false){
  const [row]=await tx`select w.seq from lifeaxis.workspaces w join lifeaxis.memberships m on w.id=m.workspace_id where w.id=${id} ${lock?tx`for update of w`:tx``}`;
  if(!row)throw new SyncError(404,'WORKSPACE_UNAVAILABLE');
  return Number(row.seq);
}
const stored=z.object({record_id:uuid,entity_type:syncType,payload:z.record(z.string(),z.unknown()),seq:z.coerce.number().int()});
export function ownerTransaction(sql:postgres.Sql,actor:UUID){
  return function scoped<T>(work:(tx:Tx)=>Promise<T>){
    return sql.begin(async tx=>{
      await tx`set local role lifeaxis_sync`;
      await tx`set local statement_timeout='5s'`;
      await tx`select set_config('request.jwt.claim.sub',${actor},true),set_config('request.jwt.claims',${JSON.stringify({sub:actor})},true)`;
      return work(tx);
    });
  }
}
export function cloudStore(sql:postgres.Sql,actor:UUID){
  const scoped=ownerTransaction(sql,actor);
  return {
    list:()=>scoped(async tx=>(await tx`select id from lifeaxis.workspaces where seq>0 order by id`).map(r=>uuid.parse(r.id))),
    enroll:(id:UUID)=>scoped(async tx=>{
      await tx`insert into lifeaxis.workspaces(id) values(${id}) on conflict do nothing`;
      if(!(await tx`select id from lifeaxis.workspaces where id=${id}`).length)throw new SyncError(404,'WORKSPACE_UNAVAILABLE');
      await tx`insert into lifeaxis.memberships(workspace_id) values(${id}) on conflict do nothing`;
      return {id};
    }),
    pull:(id:UUID,after:string,limit=100)=>scoped(async tx=>{
      const seq=await authorize(tx,id),start=position(id,after);
      if(start>seq)throw new SyncError(410,'CURSOR_EXPIRED');
      const rows=await tx`select entity_type,record_id,seq,payload from lifeaxis.change_log where workspace_id=${id} and seq>${start} and seq<=${seq} order by seq limit ${z.int().min(1).max(100).parse(limit)}`;
      const changes=[];let size=0,last=start;
      for(const value of rows){
        const r=stored.parse(value),record=parseRow(r.entity_type,r.payload,r.record_id,id);
        size+=Buffer.byteLength(JSON.stringify(record));if(size>2500000&&changes.length)break;
        last=r.seq;changes.push({cursor:cursor(id,last),entity_type:r.entity_type,record_id:r.record_id,version:record.version,record,action:record.deleted_at?'delete':'upsert'});
      }
      return pullPage.parse({schema_version:1,changes,next_cursor:cursor(id,last),has_more:last<seq});
    }),
    push:(id:UUID,input:PushPage)=>scoped(async tx=>{
      const page=pushPage.parse(input),bid=page.batch_id;
      const seq=await authorize(tx,id,true);
      const digest=createHash('sha256').update(JSON.stringify(page)).digest('hex');
      const [prior]=await tx`select digest,receipt from lifeaxis.operation_log where workspace_id=${id} and batch_id=${bid}`;
      if(prior){
        if(String(prior.digest).split(',')[page.page]!==digest)throw new SyncError(409,'IDEMPOTENCY_MISMATCH');
        return receipt.parse(prior.receipt);
      }
      await tx`delete from lifeaxis.upload_pages where workspace_id=${id} and received_at<now()-interval '24 hours'`;
      await tx`insert into lifeaxis.upload_pages(workspace_id,batch_id,page,digest,payload) values(${id},${bid},${page.page},${digest},${JSON.stringify(page)}::text::jsonb) on conflict do nothing`;
      const [part]=await tx`select digest from lifeaxis.upload_pages where workspace_id=${id} and batch_id=${bid} and page=${page.page}`;
      if(part?.digest!==digest)throw new SyncError(409,'IDEMPOTENCY_MISMATCH');
      if(page.page+1<page.pages)return {staged:page.page};
      const parts=await tx`select payload,digest from lifeaxis.upload_pages where workspace_id=${id} and batch_id=${bid} order by page`;
      if(parts.length!==page.pages)throw new SyncError(409,'INCOMPLETE_UPLOAD');
      const operations=parts.flatMap((part,index)=>{
        const p=pushPage.parse(part.payload);
        if(p.device_id!==page.device_id||p.pages!==page.pages||p.page!==index)throw new SyncError(409,'IDEMPOTENCY_MISMATCH');
        return p.operations;
      });
      if(new Set(operations.map(o=>o.record_id)).size!==operations.length)throw new SyncError(400,'DUPLICATE_RECORD');
      const records=new Map<UUID,Item>();
      for(const value of await tx`select distinct on(record_id) record_id,entity_type,payload,seq from lifeaxis.change_log where workspace_id=${id} order by record_id,version desc`){
        const r=stored.parse(value);records.set(r.record_id,{entity_type:r.entity_type,row:parseRow(r.entity_type,r.payload,r.record_id,id)});
      }
      const at=instant.parse(new Date().toISOString());
      const writes=operations.map((op,index)=>{
        const old=records.get(op.record_id);
        if((old?.row.version??0)!==op.base_version)throw new SyncError(409,'VERSION_CONFLICT');
        const item=materialize(op,old,id,at);records.set(op.record_id,item);
        return {seq:seq+index+1,record_id:item.row.id,version:item.row.version,entity_type:item.entity_type,payload:item.row};
      });
      const next=reconstruct(records.values());
      if(next.workspace.id!==id||records.size>50001||Buffer.byteLength(JSON.stringify(next))>20971520)throw new SyncError(413,'WORKSPACE_LIMIT');
      if(seq){
        const changed=new Set(writes.filter(w=>w.entity_type==='calendar_blocks'||w.entity_type==='recurrence_rules').map(w=>w.record_id));
        // Only validate flexible reservations here. Direct user edits to locks are handled by the calendar editor.
        try{checkReservations(next,changed);}
        catch{throw new SyncError(409,'SCHEDULE_CONFLICT');}
      }
      await tx`insert into lifeaxis.change_log(workspace_id,seq,record_id,version,entity_type,payload)
        select ${id},p.* from jsonb_to_recordset(${JSON.stringify(writes)}::text::jsonb) as p(seq bigint,record_id uuid,version int,entity_type text,payload jsonb)`;
      const end=seq+writes.length;
      await tx`update lifeaxis.workspaces set seq=${end} where id=${id}`;
      const result={batch_id:bid,count:writes.length,committed_cursor:cursor(id,end)};
      await tx`insert into lifeaxis.operation_log(workspace_id,batch_id,device_id,digest,receipt) values(${id},${bid},${page.device_id},${parts.map(p=>p.digest).join(',')},${JSON.stringify(result)}::text::jsonb)`;
      await tx`delete from lifeaxis.upload_pages where workspace_id=${id} and batch_id=${bid}`;
      return result;
    }),
  };
}
