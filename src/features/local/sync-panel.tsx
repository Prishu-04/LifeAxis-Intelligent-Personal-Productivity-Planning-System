'use client';
import { useState } from 'react';
import { Button,Field } from '../../components/ui';
import { entries,sessionSchema,type Session } from '../../domain/sync';
import { revisionSum } from '../../lib/repository';
import { CloudError,download,request,synchronize } from './sync';
import type { Local } from './settings';

function Differences({local,cloud}:{local:Record<string,unknown>;cloud:Record<string,unknown>}){
  const fields=[...new Set([...Object.keys(local),...Object.keys(cloud)])].filter(k=>
    !['version','updated_at','created_at'].includes(k)&&JSON.stringify(local[k])!==JSON.stringify(cloud[k]));
  return <div className="stack notice">
    {fields.length===0&&<p>Both versions have the same content.</p>}
    {fields.map(k=><div key={k}><strong>{k.replaceAll('_',' ')}</strong>
      <p>Local · {JSON.stringify(local[k])??'Missing'}</p><p>Cloud · {JSON.stringify(cloud[k])??'Missing'}</p></div>)}
    <details><summary>Full versions</summary><strong>Local</strong><pre style={{whiteSpace:'pre-wrap'}}>{JSON.stringify(local,null,2)}</pre>
      <strong>Cloud</strong><pre style={{whiteSpace:'pre-wrap'}}>{JSON.stringify(cloud,null,2)}</pre></details>
  </div>;
}

export function SyncPanel({local}:{local:Local}){
  const {repo,state}=local,meta=state.sync;
  const [session,setSession]=useState<Session>(),[login,setLogin]=useState(false),[sent,setSent]=useState(false);
  const [email,setEmail]=useState(''),[token,setToken]=useState(''),[preview,setPreview]=useState<number>();
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState('');
  async function run(work:()=>Promise<void>){
    setBusy(true);setNotice('');
    try{await work();}catch(e){
      const code=e instanceof CloudError?e.message:'';
      if(['REAUTHENTICATE','ACCOUNT_CHANGED'].includes(code)){
        setSession(undefined);setPreview(undefined);setLogin(true);setToken('');setNotice('Sign in again with your enrolled account. Local changes are safe.');
      }else setNotice(code==='SYNC_DISABLED'?'Cloud sync is not configured here. Local planning and backups remain available.':
        code==='SCHEDULE_CONFLICT'?'Conflicting reservations. Review the calendar before retrying.':
        code==='RATE_LIMIT'?'Please retry in one minute.':'Could not finish. Check your connection and retry. Unsynced edits stay on this device.');
    }finally{setBusy(false);}
  }
  async function connect(){setSession(sessionSchema.parse(await request('session')));setLogin(false);setSent(false);setToken('');}
  async function sync(){if(session)setNotice(await synchronize(repo,session.user_id)?'Sync complete.':'Review conflicting versions below.');}
  const owner=session?.user_id;
  const rows=meta?.conflicts.length?entries(state):[];
  const conflicts=new Map(meta?.conflicts.filter(c=>c.version>(meta.versions[c.record_id]??0)).map(c=>[c.record_id,c]));
  return <div className="stack" style={{overflowWrap:'anywhere',minWidth:0}}>
    <p>{meta?`${meta.paused?'Paused':'Manual sync'} · ${meta.pending} pending batches · ${meta.last?`Last checked ${new Date(meta.last).toLocaleString()}`:'Never synced'}`:'Local only. Signing in does not upload records or connect external services.'}</p>
    {meta&&!meta.paused&&<Button disabled={busy} variant="secondary" onClick={()=>run(()=>repo.pauseSync(true))}>Pause sync</Button>}
    {!session&&!login&&<Button disabled={busy} onClick={()=>run(connect)}>Open sync account</Button>}
    {!session&&login&&<><Field label="Account email" type="email" autoComplete="email" value={email} onChange={e=>{setEmail(e.target.value);setSent(false);}}/>
      <Button disabled={busy||!email} onClick={()=>run(async()=>{await request('auth/code',undefined,{email});setSent(true);setNotice('Check your existing account email for a one-time code.');})}>Send sign-in code</Button>
      {sent&&<><Field label="One-time code" inputMode="numeric" autoComplete="one-time-code" value={token} onChange={e=>setToken(e.target.value)}/>
        <Button disabled={busy||!token} onClick={()=>run(async()=>{await request('auth/verify',undefined,{email,token});await connect();})}>Verify code</Button></>}
      <Button disabled={busy} variant="secondary" onClick={()=>{setLogin(false);setSent(false);setToken('');setNotice('');}}>Stay local</Button></>}
    {session&&owner&&<><p>Signed in as {session.email}. Signing out leaves local copies on this browser profile.</p>
      {session.workspace_ids.filter(id=>!local.entries.some(e=>e.id===id)).map(id=><Button key={id} disabled={busy} variant="secondary" onClick={()=>run(async()=>{await download(id,owner);location.assign('/today');})}>Download workspace {id.slice(0,8)}</Button>)}
      {!meta?(preview===undefined?<Button disabled={busy} onClick={()=>setPreview(revisionSum(state))}>Preview upload</Button>:<>
        <h3>Upload {state.workspace.name}?</h3><p>Includes settings and all linked planning records, notes, imports and deleted items. Journal, finance and health logs are excluded. Future edits queue for manual sync. Cloud administrators can access stored data.</p>
        <ul>{Object.entries(state.records).filter(([,r])=>r.length).map(([k,r])=><li key={k}>{k.replaceAll('_',' ')} · {r.length}</li>)}</ul>
        <Button disabled={busy} onClick={()=>run(async()=>{await repo.enroll(owner,preview);setPreview(undefined);await sync();})}>Enable sync and upload</Button>
        <Button disabled={busy} variant="secondary" onClick={()=>setPreview(undefined)}>Keep local only</Button></>):meta.owner!==owner?<p>This workspace belongs to another account.</p>:meta.paused?
        <Button disabled={busy} onClick={()=>run(()=>repo.pauseSync(false))}>Resume manual sync</Button>:meta.conflicts.length?<>
          <h3>Review versions</h3><p>Choose one side for all overlapping changes. Unrelated edits are preserved. Export a backup first to retain a separate copy.</p>
          {[...conflicts.values()].map(c=><details key={c.record_id} open={conflicts.size===1}><summary>{c.entity_type.replaceAll('_',' ')} · {c.record_id.slice(0,8)}</summary>
            <Differences local={rows.find(r=>r.row.id===c.record_id)?.row??{}} cloud={c.record}/></details>)}
          {[false,true].map(useCloud=><Button key={String(useCloud)} disabled={busy} onClick={()=>run(async()=>{await repo.receive(owner,meta.cursor,meta.conflicts,{useCloud,revision:revisionSum(state),order:meta.order});await sync();})}>{useCloud?'Use cloud versions':'Keep local versions'}</Button>)}</>:
        <Button disabled={busy} onClick={()=>run(sync)}>Sync now</Button>}
      <Button disabled={busy} variant="secondary" onClick={()=>run(async()=>{await request('auth/logout',undefined,{});window.dispatchEvent(new Event('lifeaxis-signout'));setSession(undefined);setPreview(undefined);setEmail('');})}>Sign out</Button></>}
    <p role="status">{busy?'Working…':notice}</p>
  </div>;
}
