import { NextRequest,NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { metric } from '@vercel/functions';
import postgres from 'postgres';
import { z } from 'zod';
import { uuid } from '../../../../domain/ids';
import { enrollment,pushPage,sessionSchema } from '../../../../domain/sync';
import { cloudStore,SyncError } from '../../../../lib/server/sync';

export const dynamic='force-dynamic';
let pool:postgres.Sql|undefined;
const attempts=new Map<string,{until:number;count:number}>();
function throttle(key:string,max:number){
  const now=Date.now();
  if(attempts.size>1000)for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);
  const slot=attempts.get(key);
  if(!slot||slot.until<now)attempts.set(key,{until:now+60000,count:1});
  else if(++slot.count>max)throw new SyncError(429,'RATE_LIMIT');
}
async function body(req:NextRequest,max=4096){
  if(!req.body||req.headers.get('content-type')?.split(';')[0]!=='application/json')throw new SyncError(400,'INVALID_REQUEST');
  const reader=req.body.getReader(),chunks:Uint8Array[]=[];let size=0;
  for(;;){const chunk=await reader.read();if(chunk.done)break;
    size+=chunk.value.length;if(size>max){await reader.cancel();throw new SyncError(413,'REQUEST_LIMIT');}chunks.push(chunk.value);}
  try{return JSON.parse(Buffer.concat(chunks).toString()) as unknown;}catch{throw new SyncError(400,'INVALID_REQUEST');}
}
const login=z.strictObject({email:z.email().max(254)});
const access='lifeaxis-access',refresh='lifeaxis-refresh';
async function handle(req:NextRequest){
  const start=performance.now(),request_id=crypto.randomUUID();
  const path=req.nextUrl.pathname.slice('/api/v1/'.length),post=req.method==='POST';
  const origin=process.env.NEXT_PUBLIC_APP_URL,url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,db=process.env.SYNC_DATABASE_URL;
  const active=process.env.APP_SYNC_ENABLED==='true'&&!!(origin&&url&&key&&db);
  const reply=(data:unknown,status=200)=>{
    const response=NextResponse.json(status>=400?{error:{code:data},request_id}:{data,request_id},{status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff'}});
    if(status===429)response.headers.set('Retry-After','60');
    if(active){const tags={outcome:String(status)};metric('sync.requests',1,tags);metric('sync.duration_ms',performance.now()-start,tags);}
    return response;
  };
  try{
    if(!active||!url||!key||!db||!origin)return reply('SYNC_DISABLED',503);
    const secure=origin.startsWith('https://');
    if((!secure&&!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin))||(!url.startsWith('https://')&&!url.startsWith('http://127.0.0.1:'))||!key.startsWith('sb_publishable_'))return reply('SYNC_DISABLED',503);
    if(req.headers.get('x-lifeaxis')!=='1'||(post&&req.headers.get('origin')!==origin)||req.headers.get('sec-fetch-site')==='cross-site')return reply('ORIGIN_DENIED',403);
    const options={httpOnly:true,secure,sameSite:'strict' as const,path:'/api/v1'};
    const provider=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}}).auth;
    const token=req.cookies.get(access)?.value;
    if(post&&path==='auth/logout'){
      const response=reply({signed_out:true});
      for(const name of [access,refresh])response.cookies.set(name,'',{...options,maxAge:0});
      if(token)await provider.admin.signOut(token,'local').catch(()=>undefined);
      return response;
    }
    if(post&&path.startsWith('auth/')){
      throttle('auth',30);
      if(path==='auth/code'){
        const {email}=login.parse(await body(req));
        const {error}=await provider.signInWithOtp({email,options:{shouldCreateUser:false}});
        if(error&&(error.status??503)>=500)throw new SyncError(503,'AUTH_UNAVAILABLE');
        return reply({requested:true});
      }
      if(path!=='auth/verify'&&path!=='auth/refresh')return reply('NOT_FOUND',404);
      if(path==='auth/refresh'&&!req.cookies.has(refresh))return reply('REAUTHENTICATE',401);
      const {data,error}=path==='auth/verify'?await provider.verifyOtp({...login.extend({token:z.string().regex(/^\d{6,10}$/)}).parse(await body(req)),type:'email'}):
        await provider.refreshSession({refresh_token:req.cookies.get(refresh)?.value??''});
      if(error||!data.session)return reply('REAUTHENTICATE',401);
      const response=reply({authenticated:true});
      response.cookies.set(access,data.session.access_token,{...options,maxAge:data.session.expires_in});
      response.cookies.set(refresh,data.session.refresh_token,{...options,maxAge:604800});return response;
    }
    if(!token)return reply('REAUTHENTICATE',401);
    const {data,error}=await provider.getUser(token);
    if(error||!data.user?.email_confirmed_at)return reply('REAUTHENTICATE',401);
    const actor=uuid.parse(data.user.id);
    throttle(actor,300);
    const connection=new URL(db);
    if(!/^lifeaxis_app(?:\.[a-z0-9]+)?$/.test(connection.username))return reply('SYNC_DISABLED',503);
    pool??=postgres(db,{max:3,prepare:false,idle_timeout:15,connect_timeout:6,ssl:['localhost','127.0.0.1'].includes(connection.hostname)?false:'verify-full',onnotice:()=>{}});
    const store=cloudStore(pool,actor);
    if(!post&&path==='session')return reply(sessionSchema.parse({user_id:actor,email:data.user.email,workspace_ids:await store.list()}));
    if(req.headers.get('x-lifeaxis-account')!==actor)return reply('ACCOUNT_CHANGED',403);
    if(post&&path==='workspaces')return reply(await store.enroll(enrollment.parse(await body(req)).id));
    const match=/^workspaces\/([^/]+)\/sync\/(pull|push)$/.exec(path);
    if(!match)return reply('NOT_FOUND',404);
    const id=uuid.parse(match[1]);
    if(post&&match[2]==='push')return reply(await store.push(id,pushPage.parse(await body(req,1600000))));
    if(!post&&match[2]==='pull')return reply(await store.pull(id,req.nextUrl.searchParams.get('after')??'',Number(req.nextUrl.searchParams.get('limit')??100)));
    return reply('METHOD_NOT_ALLOWED',405);
  }catch(e){
    if(e instanceof SyncError)return reply(e.code,e.status);
    if(e instanceof z.ZodError)return reply('INVALID_REQUEST',400);
    return reply('SYNC_UNAVAILABLE',503);
  }
}
export const GET=handle;
export const POST=handle;
