import {z} from 'zod';
import {permissions,resource,type Capability,type Resource} from '../../domain/connect';

export const credentials=z.strictObject({access:z.string().min(1).max(8192),refresh:z.string().min(1).max(8192).optional(),expires:z.int()});
const grant=z.strictObject({subject:z.string().min(1).max(256),label:z.string().min(1).max(120),scopes:permissions,credentials});
const page=z.strictObject({resources:resource.array().max(100),cursor:z.string().max(1024),more:z.boolean()});
type Tokens=z.infer<typeof credentials>;
type Start={state:string;challenge:string;redirect:string;scopes:Capability[]};
export interface Adapter {
  id:string;label:string;issuer:string;authorizationEndpoint:string;capabilities:Capability[];
  authorize(input:Start):URL;
  exchange(input:{code:string;verifier:string;redirect:string}):Promise<z.infer<typeof grant>>;
  renew(refresh:string):Promise<z.infer<typeof grant>>;
  list(tokens:Tokens,scopes:Capability[],cursor:string|null):Promise<z.infer<typeof page>>;
  revoke(tokens:Tokens):Promise<void>;
  write?(tokens:Tokens,resource:Resource):Promise<void>;
}
export class ProviderFailure extends Error {
  constructor(readonly reason:'expired'|'rate_limit'|'unavailable'){super(reason);}
}

// Only the disposable loopback harness supplies a provider in this phase.
export function registry(origin:string):Map<string,Adapter>{
  const providers=new Map<string,Adapter>();
  const issuer=process.env.CONNECT_TEST_ISSUER;
  if(process.env.VERCEL||origin!=='http://127.0.0.1:3298'||!issuer||!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(issuer))return providers;
  async function call(path:string,data:unknown){
    const response=await fetch(issuer+path,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(4000),
      headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    if(!response.ok)throw new ProviderFailure(response.status===401?'expired':response.status===429?'rate_limit':'unavailable');
    return response.json();
  }
  const authorizationEndpoint=issuer+'/authorize';
  providers.set('fixture',{
    id:'fixture',label:'Synthetic workspace',issuer,authorizationEndpoint,capabilities:['calendar.read','repository.read'],
    authorize({state,redirect,scopes,challenge}){
      const url=new URL(authorizationEndpoint);
      url.search=new URLSearchParams({state,redirect_uri:redirect,scope:scopes.join(' '),response_type:'code',code_challenge:challenge,code_challenge_method:'S256'}).toString();return url;
    },
    exchange:async input=>grant.parse(await call('/exchange',input)),
    renew:async refresh=>grant.parse(await call('/renew',{refresh})),
    list:async(tokens,scopes,cursor)=>page.parse(await call('/resources',{access:tokens.access,scopes,cursor})),
    revoke:async tokens=>{await call('/revoke',tokens);},
  });
  return providers;
}
