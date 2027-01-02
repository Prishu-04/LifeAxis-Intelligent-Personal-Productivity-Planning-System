import type postgres from 'postgres';
import {z} from 'zod';
import {uuid,type UUID} from '../../domain/ids';
import {connectCommand,directorySchema,permissions,type Capability} from '../../domain/connect';
import {ownerTransaction,SyncError} from './sync';
import {fingerprint,nonce,vault} from './connect-vault';
import {credentials,ProviderFailure,registry} from './providers';

const sameScopes=(left:Capability[],right:Capability[])=>left.length===right.length&&left.every(s=>right.includes(s));
const missing=()=>new SyncError(404,'CONNECTION_UNAVAILABLE');
const account=z.object({id:uuid,provider:z.string(),subject:z.string(),scopes:permissions,vault:z.string(),cursor_value:z.string().nullable()});
export function connector(sql:postgres.Sql,actor:UUID,origin:string){
  const scoped=ownerTransaction(sql,actor),providers=registry(origin);
  const key=process.env.TOKEN_ENCRYPTION_KEY;
  if(process.env.APP_INTEGRATIONS_ENABLED!=='true'||!key||!providers.size)throw new SyncError(503,'CONNECT_DISABLED');
  const safe=vault(key,process.env.TOKEN_ENCRYPTION_PREVIOUS_KEY);
  const adapter=(id:string)=>{const p=providers.get(id);if(!p)throw missing();return p;};
  const callback=(provider:string)=>`${origin}/api/v1/connect/callback/${provider}`;
  const context=(ws:UUID,id:UUID,provider:string)=>JSON.stringify([actor,ws,id,provider]);
  const unpack=(ws:UUID,row:z.infer<typeof account>)=>credentials.parse(JSON.parse(safe.open(row.vault,context(ws,row.id,row.provider))));
  async function access(tx:postgres.TransactionSql,ws:UUID){
    if(!(await tx`select id from lifeaxis.workspaces where id=${ws} and seq>0 for update`).length)throw missing();
  }
  async function list(ws:UUID){
    return scoped(async tx=>{
      await access(tx,ws);
      const rows=await tx`select c.id,c.provider,c.label,c.scopes,c.last_success,c.problem,j.available_at,
        case when c.problem='expired' then 'reauthorize' when j.lease is not null and j.available_at>now() then 'syncing'
        when j.attempts>0 then 'retry' when j.connection_id is not null then 'queued' when c.problem is not null then 'failed'
        when c.last_success<now()-interval '24 hours' then 'stale' else 'connected' end as status,
        (select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'external_id',external_id,'label',label) order by label),'[]')
          from lifeaxis.connector_resources r where r.workspace_id=c.workspace_id and r.connection_id=c.id) as resources
        from lifeaxis.connections c left join lifeaxis.connector_jobs j on j.workspace_id=c.workspace_id and j.connection_id=c.id
        where c.workspace_id=${ws} order by c.label,c.id`;
      return directorySchema.parse({providers:[...providers.values()].map(({id,label,capabilities})=>({id,label,capabilities})),
        accounts:rows.map(({available_at,last_success,...r})=>({...r,last_success:last_success?new Date(last_success).toISOString():null,retry_at:available_at?new Date(available_at).toISOString():null}))});
    });
  }
  async function finish(provider:string,session:string,query:URLSearchParams){
    const p=adapter(provider),hash=fingerprint(query.get('state')??'');
    // Consume before any exchange, including denial. No retry can reuse this state.
    const [flow]=await scoped(tx=>tx`delete from lifeaxis.oauth_flows where state_hash=${hash} and session_hash=${fingerprint(session)} and provider=${provider} and expires_at>now() returning *`);
    if(!flow||query.get('iss')!==p.issuer||query.has('error')||['iss','state','code'].some(k=>query.getAll(k).length!==1))throw missing();
    const ws=uuid.parse(flow.workspace_id),scopes=permissions.parse(flow.scopes);
    const grant=await p.exchange({code:z.string().min(1).max(2048).parse(query.get('code')),verifier:safe.open(flow.verifier,hash),redirect:callback(provider)});
    if(!sameScopes(scopes,grant.scopes))throw new SyncError(403,'SCOPE_DENIED');
    await scoped(async tx=>{
      await access(tx,ws);
      const id=uuid.parse(flow.target??crypto.randomUUID());
      const box=safe.seal(JSON.stringify(grant.credentials),context(ws,id,provider));
      if(flow.target){
        const updated=await tx`update lifeaxis.connections set vault=${box},label=${grant.label},problem=null,next_allowed=now(),scopes=${scopes},cursor_value=null,last_success=null
          where workspace_id=${ws} and id=${id} and subject=${grant.subject} and provider=${provider} returning id`;
        if(!updated.length)throw missing();
        await tx`delete from lifeaxis.connector_resources where workspace_id=${ws} and connection_id=${id}`;
        await tx`delete from lifeaxis.connector_jobs where workspace_id=${ws} and connection_id=${id}`;
      }else{
        if((await tx`select id from lifeaxis.connections where workspace_id=${ws}`).length>=20)throw new SyncError(409,'ACCOUNT_LIMIT');
        await tx`insert into lifeaxis.connections(workspace_id,id,provider,subject,label,scopes,vault) values(${ws},${id},${provider},${grant.subject},${grant.label},${scopes},${box})`;
      }
    });
  }
  async function refresh(ws:UUID,id:UUID){
    const lease=crypto.randomUUID();
    const row=await scoped(async tx=>{
      const [r]=await tx`select * from lifeaxis.connections where workspace_id=${ws} and id=${id} for update`;
      if(!r)throw missing();if(r.problem==='expired')throw new SyncError(409,'REAUTHORIZE');
      if(new Date(r.next_allowed).getTime()>Date.now())throw new SyncError(429,'RATE_LIMIT');
      await tx`insert into lifeaxis.connector_jobs(workspace_id,connection_id) values(${ws},${id}) on conflict do nothing`;
      const [job]=await tx`update lifeaxis.connector_jobs set lease=${lease},available_at=now()+interval '20 seconds',attempts=attempts+1
        where workspace_id=${ws} and connection_id=${id} and available_at<=now() returning attempts`;
      if(!job)throw new SyncError(429,'RATE_LIMIT');
      await tx`update lifeaxis.connections set next_allowed=now()+interval '5 seconds' where workspace_id=${ws} and id=${id}`;
      return {...account.parse(r),attempt:Number(job.attempts)};
    });
    const p=adapter(row.provider);
    try{
      let tokens=unpack(ws,row);
      if(tokens.expires<=Date.now()+10000){
        if(!tokens.refresh)throw new ProviderFailure('expired');
        const grant=await p.renew(tokens.refresh);
        if(grant.subject!==row.subject||!sameScopes(grant.scopes,row.scopes))throw new ProviderFailure('expired');
        tokens=grant.credentials;
      }
      const box=safe.seal(JSON.stringify(tokens),context(ws,id,p.id));
      const updated=await scoped(tx=>tx`update lifeaxis.connections set vault=${box} where workspace_id=${ws} and id=${id} and exists
        (select 1 from lifeaxis.connector_jobs where workspace_id=${ws} and connection_id=${id} and lease=${lease} and available_at>now()) returning id`);
      if(!updated.length)throw missing();
      const page=await p.list(tokens,row.scopes,row.cursor_value);
      await scoped(async tx=>{
        if(!(await tx`select id from lifeaxis.connections where workspace_id=${ws} and id=${id} for update`).length)throw missing();
        if(!(await tx`delete from lifeaxis.connector_jobs where workspace_id=${ws} and connection_id=${id} and lease=${lease} and available_at>now() returning connection_id`).length)throw missing();
        for(const item of page.resources){
          const required={calendar:'calendar.read',repository:'repository.read',mailbox:'mail.metadata',file:'files.read',task_list:'tasks.read'} as const;
          if(!row.scopes.includes(required[item.kind]))throw new ProviderFailure('expired');
          await tx`insert into lifeaxis.connector_resources values(${ws},${id},${item.external_id},${item.kind},${item.label}) on conflict(workspace_id,connection_id,kind,external_id) do update set label=excluded.label`;
        }
        await tx`update lifeaxis.connections set problem=null,cursor_value=${page.cursor},last_success=case when ${page.more} then last_success else now() end where workspace_id=${ws} and id=${id}`;
        if(page.more)await tx`insert into lifeaxis.connector_jobs(workspace_id,connection_id) values(${ws},${id})`;
      });
    }catch(e){
      const reason=e instanceof ProviderFailure?e.reason:'unavailable';
      const seconds=reason==='rate_limit'?60:Math.min(300,5*2**row.attempt);
      await scoped(async tx=>{
        await tx`select id from lifeaxis.connections where workspace_id=${ws} and id=${id} for update`;
        const changed=await tx`update lifeaxis.connector_jobs set lease=null,available_at=now()+make_interval(secs=>${seconds}) where workspace_id=${ws} and connection_id=${id} and lease=${lease} returning connection_id`;
        if(!changed.length)return;
        await tx`update lifeaxis.connections set problem=${reason},next_allowed=now()+make_interval(secs=>${seconds}) where workspace_id=${ws} and id=${id}`;
        if(reason==='expired'||row.attempt>=5)await tx`delete from lifeaxis.connector_jobs where workspace_id=${ws} and connection_id=${id}`;
      });
    }
  }
  async function command(ws:UUID,session:string,input:unknown){
    const cmd=connectCommand.parse(input);
    if(cmd.action==='authorize'){
      const p=adapter(cmd.provider),state=nonce(),verifier=nonce(),hash=fingerprint(state);
      if(cmd.scopes.some(scope=>!p.capabilities.includes(scope)))throw new SyncError(403,'SCOPE_DENIED');
      const url=p.authorize({state,challenge:fingerprint(verifier),redirect:callback(p.id),scopes:cmd.scopes});
      if(url.origin+url.pathname!==p.authorizationEndpoint||url.username||url.password)throw missing();
      await scoped(async tx=>{
        await access(tx,ws);
        if(cmd.target&&!(await tx`select id from lifeaxis.connections where workspace_id=${ws} and id=${cmd.target} and provider=${p.id}`).length)throw missing();
        await tx`delete from lifeaxis.oauth_flows where workspace_id=${ws} and expires_at<=now()`;
        if((await tx`select state_hash from lifeaxis.oauth_flows where workspace_id=${ws}`).length>=10)throw new SyncError(429,'RATE_LIMIT');
        await tx`insert into lifeaxis.oauth_flows(workspace_id,state_hash,session_hash,provider,scopes,verifier,target) values(${ws},${hash},${fingerprint(session)},${p.id},${cmd.scopes},${safe.seal(verifier,hash)},${cmd.target??null})`;
      });
      return {url:url.href};
    }
    if(cmd.action==='refresh'){await refresh(ws,cmd.id);return {checked:true};}
    const [removed]=await scoped(tx=>tx`delete from lifeaxis.connections where workspace_id=${ws} and id=${cmd.id} returning *`);
    if(!removed)throw missing();
    try{const r=account.parse(removed);await adapter(r.provider).revoke(unpack(ws,r));return {revoked:true};}
    catch{return {revoked:false};}
  }
  async function notify(ws:UUID,id:UUID,delivery:UUID){
    return scoped(async tx=>{
      if(!(await tx`select id from lifeaxis.connections where workspace_id=${ws} and id=${id} and provider='fixture' for update`).length)throw missing();
      await tx`delete from lifeaxis.connector_events where workspace_id=${ws} and connection_id=${id} and received_at<now()-interval '1 day'`;
      const saved=await tx`insert into lifeaxis.connector_events(workspace_id,connection_id,delivery) values(${ws},${id},${delivery}) on conflict do nothing returning delivery`;
      if(saved.length)await tx`insert into lifeaxis.connector_jobs(workspace_id,connection_id) values(${ws},${id}) on conflict do nothing`;
      return {accepted:!!saved.length};
    });
  }
  return {list,command,finish,notify};
}
