'use client';
import {useEffect,useState} from 'react';
import {Plug,RefreshCw} from 'lucide-react';
import {z} from 'zod';
import {Button,Field} from '../../components/ui';
import {descriptions,directorySchema,type Capability,type Directory} from '../../domain/connect';
import {CloudError,request} from './sync';
import type {Local} from './settings';

const status={connected:'Connected',syncing:'Refreshing',stale:'Stale',reauthorize:'Authorization expired',retry:'Retry pending',failed:'Refresh failed',queued:'Refresh queued'};
export function Connections({local}:{local:Local}){
  const owner=local.state.sync?.owner,path=`workspaces/${local.state.workspace.id}/connections`;
  const [data,setData]=useState<Directory>(),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
  const [filter,setFilter]=useState(''),[remove,setRemove]=useState(''),[adding,setAdding]=useState('');
  const [scopes,setScopes]=useState<Capability[]>([]);
  useEffect(()=>{
    let current=true;
    const outcome=new URLSearchParams(location.search).get('connect');
    if(owner&&outcome){
      history.replaceState(history.state,'',location.pathname+'#connect');
      void request(path,owner).then(value=>{if(current){setData(directorySchema.parse(value));setNotice(outcome==='authorized'?'Review connected accounts below.':'Authorization declined or expired. Try again.');document.getElementById('connect')?.scrollIntoView();}}).catch(()=>{if(current)setNotice('Sign in to check connections.');});
    }
    const clear=()=>{setData(undefined);setNotice('');};
    window.addEventListener('lifeaxis-signout',clear);
    return ()=>{current=false;window.removeEventListener('lifeaxis-signout',clear);};
  },[owner,path]);
  async function run(command?:{action:'authorize'|'disconnect'|'refresh';[key:string]:unknown}){
    if(!owner)return;
    setBusy(true);setNotice('');
    try{
      if(command){const response=await request(path,owner,command);
        if(command.action==='authorize'){location.assign(z.object({url:z.url()}).parse(response).url);return;}
        if(command.action==='disconnect'){
          setFilter('');setRemove('');setData(undefined);
          setNotice(z.object({revoked:z.boolean()}).parse(response).revoked?'Disconnected. Provider access revoked.':'Disconnected here. Revoke access at the provider too.');
        }
      }
      setData(directorySchema.parse(await request(path,owner)));
    }catch(e){
      const code=e instanceof CloudError?e.message:'';
      if(code!=='RATE_LIMIT')setData(undefined);
      setNotice(code==='RATE_LIMIT'?'Refresh is limited. Wait and try again.':code==='CONNECT_DISABLED'?'External connections are unavailable on this installation.':
        ['ACCOUNT_CHANGED','REAUTHENTICATE'].includes(code)?'Sign in to the workspace owner account in Settings.':'Could not check this connection. Try again.');
    }finally{setBusy(false);}
  }
  return <section className="stack connector" aria-label="External accounts">
    <p>Each account needs separate permission. Workspace sign-in grants no external access.</p>
    {!owner?<div className="notice">Account linking is unavailable in local-only mode. You can keep planning offline.</div>:
      <Button variant="secondary" disabled={busy} onClick={()=>run()}><Plug/>{data?'Check connection status':'Manage external accounts'}</Button>}
    {notice&&<p role="status">{notice}</p>}
    {data?.providers.map(p=><div key={p.id} className="stack">
      {adding===p.id?<fieldset className="notice stack"><legend>Permissions for {p.label}</legend>
        {p.capabilities.map(scope=><label key={scope}><input type="checkbox" checked={scopes.includes(scope)} onChange={e=>setScopes(e.target.checked?[...scopes,scope]:scopes.filter(s=>s!==scope))}/> {descriptions[scope]}</label>)}
        <Button disabled={busy||!scopes.length} onClick={()=>run({action:'authorize',provider:p.id,scopes})}>Continue to provider</Button>
        <Button variant="ghost" onClick={()=>setAdding('')}>Cancel</Button></fieldset>:
        <Button disabled={busy} onClick={()=>{setAdding(p.id);setScopes([]);}}>Add {p.label} account</Button>}
    </div>)}
    {data&&data.accounts.length>1&&<Field kind="select" label="Filter accounts" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All accounts</option>
      {data.accounts.map(c=><option key={c.id} value={c.id}>{c.label} · {c.id.slice(0,6)}</option>)}</Field>}
    {data?.accounts.filter(c=>!filter||filter===c.id).map(c=><article className="notice stack" key={c.id} aria-label={c.label}>
      <div><small>{data.providers.find(p=>p.id===c.provider)?.label} · {c.id.slice(0,6)}</small><h3>{c.label}</h3></div>
      <strong>{status[c.status]}</strong><p>{c.scopes.map(s=>descriptions[s]).join(' · ')}</p>
      {c.resources.length>0&&<ul>{c.resources.map(r=><li key={`${r.kind}:${r.external_id}`}>{r.kind} · {r.label}</li>)}</ul>}
      <small>Last success · {c.last_success?new Date(c.last_success).toLocaleString():'Never'}</small>
      {c.problem&&<p role="status">{c.problem==='expired'?'Reauthorize this account.':c.problem==='rate_limit'?'Provider rate limit.':'Provider unavailable.'} {c.retry_at&&`Retry after ${new Date(c.retry_at).toLocaleTimeString()}.`}</p>}
      {remove===c.id?<><p>Remove credentials, cached resources and queued work for {c.label} and request revocation? Your tasks and other accounts stay intact.</p>
        <Button disabled={busy} onClick={()=>run({action:'disconnect',id:c.id,confirm:true})}>Confirm disconnect</Button><Button variant="ghost" disabled={busy} onClick={()=>setRemove('')}>Cancel</Button></>:
        <><Button disabled={busy||c.status==='reauthorize'} onClick={()=>run({action:'refresh',id:c.id})}><RefreshCw/>Refresh</Button>
        <Button variant="secondary" disabled={busy} onClick={()=>run({action:'authorize',provider:c.provider,target:c.id,scopes:c.scopes})}>Reauthorize</Button>
        <Button variant="ghost" disabled={busy} onClick={()=>setRemove(c.id)}>Disconnect</Button></>}
    </article>)}
    <details><summary>Service availability</summary><p>Google Workspace, Outlook and GitHub are unavailable until configured and approved. Gmail access has not been verified. LeetCode has no live connection. Record practice manually in Study.</p></details>
  </section>;
}
