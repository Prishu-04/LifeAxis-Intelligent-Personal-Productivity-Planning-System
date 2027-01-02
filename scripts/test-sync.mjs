// Disposable, loopback-only Supabase Auth and PostgreSQL. Never read project credentials.
import {execFileSync,spawn} from 'node:child_process';
import {createServer,request} from 'node:http';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {createRequire} from 'node:module';
import {chromium,expect} from '@playwright/test';
import postgres from 'postgres';

const name='lx-'+randomUUID().slice(0,10),containers=[];
function docker(...args){return execFileSync('docker',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();}
function run(service,image,port,env={}){
  const id=docker('run','--rm','-d','--network',name,'--network-alias',service,'-p',`127.0.0.1::${port}`,...Object.entries(env).flatMap(([k,v])=>['-e',`${k}=${v}`]),image);
  containers.push(id);return Number(docker('port',id,String(port)).split(':').at(-1));
}
async function ready(check){for(let i=0;i<100;i++){try{if(await check())return;}catch{}await delay(200);}throw Error('Local dependency failed to start');}
const pass=randomUUID(),appPass=randomUUID(),origin='http://127.0.0.1:3298';
let sql,proxy,server,browser;
try{
  docker('network','create',name);
  const pg=run('db','postgres:17-alpine',5432,{POSTGRES_PASSWORD:pass});
  sql=postgres(`postgres://postgres:${pass}@127.0.0.1:${pg}/postgres`,{onnotice:()=>{}});
  await ready(()=>sql`select 1`);
  await sql.unsafe(`create schema auth; alter role postgres set search_path=auth,public;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
  const mail=`http://127.0.0.1:${run('mail','axllent/mailpit:latest',8025)}`;
  run('template','nginx:alpine',80);
  docker('exec',containers.at(-1),'sh','-c',`echo 'Login code {{ .Token }}' > /usr/share/nginx/html/otp`);
  const auth=run('auth','supabase/gotrue:v2.180.0',9999,{
    GOTRUE_API_HOST:'0.0.0.0',GOTRUE_API_PORT:'9999',API_EXTERNAL_URL:origin,GOTRUE_SITE_URL:origin,
    GOTRUE_DB_DRIVER:'postgres',GOTRUE_DB_DATABASE_URL:`postgres://postgres:${pass}@db:5432/postgres?sslmode=disable`,
    GOTRUE_JWT_SECRET:randomUUID()+randomUUID(),GOTRUE_JWT_AUD:'authenticated',GOTRUE_EXTERNAL_EMAIL_ENABLED:'true',
    GOTRUE_MAILER_AUTOCONFIRM:'true',GOTRUE_MAILER_TEMPLATES_MAGIC_LINK:'http://template/otp',GOTRUE_SMTP_HOST:'mail',GOTRUE_SMTP_PORT:'1025',GOTRUE_SMTP_ADMIN_EMAIL:'test@example.com',GOTRUE_SMTP_MAX_FREQUENCY:'1s',GOTRUE_RATE_LIMIT_EMAIL_SENT:'50'});
  await ready(async()=> (await fetch(`http://127.0.0.1:${auth}/health`)).ok);
  await sql.unsafe(readFileSync('supabase/migrations/202701020001_sync.sql','utf8'));
  await sql.unsafe(`create role lifeaxis_app login noinherit password '${appPass}'; grant lifeaxis_sync to lifeaxis_app;`);
  const email='synthetic@example.com';
  for(const address of [email,'other@example.com']){
    const res=await fetch(`http://127.0.0.1:${auth}/signup`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:address,password:randomUUID()})});
    expect(res.ok).toBe(true);
  }
  proxy=createServer((req,res)=>{
    const upstream=request({hostname:'127.0.0.1',port:auth,path:req.url.replace(/^\/auth\/v1/,''),method:req.method,headers:req.headers},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res);});
    upstream.on('error',()=>res.end());req.pipe(upstream);
  });
  await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));
  server=spawn(process.execPath,[createRequire(import.meta.url).resolve('next/dist/bin/next'),'start','--hostname','127.0.0.1','--port','3298'],{env:{...process.env,APP_SYNC_ENABLED:'true',NEXT_PUBLIC_APP_URL:origin,NEXT_PUBLIC_SUPABASE_URL:`http://127.0.0.1:${proxy.address().port}`,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_synthetic',SYNC_DATABASE_URL:`postgres://lifeaxis_app:${appPass}@127.0.0.1:${pg}/postgres`}});
  await ready(async()=> (await fetch(origin)).ok);
  browser=await chromium.launch();
  const button=(p,name)=>p.getByRole('button',{name,exact:true});
  async function device(width,address=email){
    const p=await browser.newPage({viewport:{width,height:900}});p.setDefaultTimeout(7000);
    await p.goto(origin);await p.getByLabel('Workspace name').fill('Synthetic planner');await button(p,'Create workspace').click();await button(p,'Customize').waitFor();
    await p.goto(origin+'/settings');await button(p,'Open sync account').click();await p.getByLabel('Account email').fill(address);
    const messages=async()=> (await (await fetch(mail+'/api/v1/messages')).json()).messages;
    const previous=(await messages())[0]?.ID;
    await button(p,'Send sign-in code').click();await ready(async()=> (await messages())[0]?.ID!==previous);
    const msg=await (await fetch(mail+'/api/v1/message/'+(await messages())[0].ID)).json();
    const code=/Login code (\d+)/.exec(msg.Text||msg.HTML)?.[1];if(!code)throw Error('OTP template missing');
    await p.getByLabel('One-time code').fill(code);await button(p,'Verify code').click();await button(p,'Preview upload').waitFor();return p;
  }
  const a=await device(1440);
  await button(a,'Preview upload').click();await button(a,'Keep local only').click();
  expect(await sql`select * from lifeaxis.workspaces`).toHaveLength(0);
  const shot=async(p,file)=>{await p.locator('#connect').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));await p.screenshot({path:`test-results/sync-db/${file}.png`});};
  await button(a,'Preview upload').click();await shot(a,'preview');
  let push;
  a.on('request',r=>{if(r.url().endsWith('/sync/push'))push=r.postDataJSON();});
  // Lose the response after commit. Retry must reuse the durable operation UUID.
  await a.route('**/sync/push',async route=>{
    const response=await route.fetch();expect(response.status()).toBe(200);await route.abort();
  },{times:1});
  await button(a,'Enable sync and upload').click();await a.getByText(/Could not finish/).waitFor();
  const original=push.batch_id;
  await a.reload();await button(a,'Open sync account').click();await button(a,'Sync now').click();await a.getByText('Sync complete.').waitFor();
  expect(push.batch_id).toBe(original);expect(await sql`select batch_id from lifeaxis.operation_log`).toHaveLength(1);
  const [{id,owner_id}]=await sql`select * from lifeaxis.workspaces`;
  const api=(p,user,body)=>p.request.fetch(`${origin}/api/v1/workspaces/${id}/sync/${body?'push':'pull?limit=2'}`,{headers:{origin,'x-lifeaxis':'1','x-lifeaxis-account':user},method:body?'POST':'GET',data:body});
  expect((await a.request.post(`${origin}/api/v1/workspaces`,{headers:{origin:'https://other.invalid','x-lifeaxis':'1','x-lifeaxis-account':owner_id},data:{id,consent:true}})).status()).toBe(403);
  expect((await api(a,owner_id,push)).status()).toBe(200);
  expect((await api(a,owner_id,{...push,device_id:randomUUID()})).status()).toBe(409);
  expect((await (await api(a,owner_id)).json()).data.has_more).toBe(true);
  const domain=push.operations.find(op=>op.entity_type==='domains');
  const additions=['alpha','beta'].map(slug=>({...domain,record_id:randomUUID(),fields:{...domain.fields,slug,name:`Synthetic ${slug}`}}));
  const batch_id=randomUUID();
  const part=page=>({...push,batch_id,page,pages:2,operations:[additions[page]]});
  for(let n=0;n<2;n++)expect((await (await api(a,owner_id,part(0))).json()).data.staged).toBe(0);
  expect(await sql`select * from lifeaxis.change_log where record_id=${additions[0].record_id}`).toHaveLength(0);
  expect((await api(a,owner_id,part(1))).status()).toBe(200);
  const deletes=additions.map(({record_id,entity_type})=>({record_id,entity_type,base_version:1,expected_local_revision:2,action:'delete'}));
  expect((await api(a,owner_id,{...push,batch_id:randomUUID(),operations:deletes})).status()).toBe(200);
  expect(await sql`select seq from lifeaxis.change_log where payload->>'deleted_at' is not null`).toHaveLength(2);
  await a.context().clearCookies({name:'lifeaxis-access'});
  await button(a,'Sync now').click();await a.getByText('Sync complete.').waitFor();
  expect((await a.context().cookies()).some(c=>c.name==='lifeaxis-access'&&c.httpOnly)).toBe(true);
  const other=await device(1024,'other@example.com');
  const [{uid}]=await sql`select id as uid from auth.users where email='other@example.com'`;
  for(const data of [undefined,push])expect((await api(other,uid,data)).status()).toBe(404);
  await sql.begin(async tx=>{
    await tx`set local role lifeaxis_sync`;await tx`select set_config('request.jwt.claim.sub',${uid},true)`;
    for(const table of ['memberships','workspaces','operation_log','upload_pages','change_log'])expect(await tx`select * from lifeaxis.${tx(table)}`).toHaveLength(0);
  });
  await expect(sql.begin(async tx=>{
    await tx`set local role lifeaxis_sync`;await tx`select set_config('request.jwt.claim.sub',${uid},true)`;
    await tx`insert into lifeaxis.operation_log values(${id},${randomUUID()},${randomUUID()},'test','{}')`;
  })).rejects.toMatchObject({code:'42501'});
  console.log('Auth, decline, interruption, replay, pagination, tombstones, refresh, origin checks and two-owner RLS passed');
  const b=await device(390);await b.getByRole('button',{name:/Download workspace/}).click();await button(b,'Customize').waitFor();
  await b.goto(origin+'/settings');await button(b,'Open sync account').click();await button(b,'Sync now').waitFor();
  async function rename(p,value){await p.getByLabel('Workspace name').fill(value);await button(p,'Save settings').click();await p.getByText(/1 pending batches/).waitFor();}
  await b.context().setOffline(true);await rename(b,'Synthetic mobile');await b.context().setOffline(false);
  await rename(a,'Synthetic desktop');await button(a,'Sync now').click();await a.getByText('Sync complete.').waitFor();
  await button(b,'Sync now').click();await button(b,'Use cloud versions').waitFor();await shot(b,'conflict');
  await button(b,'Use cloud versions').click();await b.getByText('Sync complete.').waitFor();await b.reload();
  await expect(b.getByLabel('Workspace name')).toHaveValue('Synthetic desktop');
  await button(b,'Open sync account').click();await button(b,'Sign out').click();await button(b,'Open sync account').waitFor();
  expect((await api(b,owner_id)).status()).toBe(401);
  console.log('Two devices, offline edit, explicit conflict choice, reload and sign-out passed');
}finally{
  await browser?.close();server?.kill();proxy?.close();await sql?.end();
  for(const id of containers.reverse())try{docker('rm','-fv',id);}catch{}
  docker('network','rm',name);
}
