import {createCipheriv,createDecipheriv,createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {uuid} from '../../domain/ids';

export const fingerprint=(value:string)=>createHash('sha256').update(value).digest('base64url');
export const nonce=()=>randomBytes(32).toString('base64url');
export function vault(active:string,previous?:string){
  const keys=[active,...(previous?[previous]:[])].map(k=>{
    const bytes=Buffer.from(k,'base64url');
    if(bytes.length!==32||bytes.toString('base64url')!==k)throw Error('Invalid vault configuration');
    return {id:fingerprint(k).slice(0,16),bytes};
  });
  return {
    seal(value:string,context:string){
      const key=keys[0]!,iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key.bytes,iv);
      cipher.setAAD(Buffer.from(context));
      const ciphertext=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);
      return [key.id,iv,cipher.getAuthTag(),ciphertext].map(p=>typeof p==='string'?p:p.toString('base64url')).join('.');
    },
    open(value:string,context:string){
      const [id,iv,tag,data,...extra]=value.split('.'),key=keys.find(k=>k.id===id);
      if(!key||!iv||!tag||!data||extra.length||Buffer.from(tag,'base64url').length!==16)throw Error('Invalid vault envelope');
      const decipher=createDecipheriv('aes-256-gcm',key.bytes,Buffer.from(iv,'base64url'));
      decipher.setAAD(Buffer.from(context));decipher.setAuthTag(Buffer.from(tag,'base64url'));
      return Buffer.concat([decipher.update(Buffer.from(data,'base64url')),decipher.final()]).toString('utf8');
    },
  };
}
export function signedDelivery(raw:string,signature:string,key:string,now=Date.now()){
  if(!key||!/^\w{64}$/.test(signature))return null;
  const expected=createHmac('sha256',key).update(raw).digest(),given=Buffer.from(signature,'hex');
  if(given.length!==expected.length||!timingSafeEqual(given,expected))return null;
  const event=z.strictObject({actor:uuid,workspace:uuid,connection:uuid,delivery:uuid,time:z.int()}).safeParse(JSON.parse(raw));
  return event.success&&Math.abs(now-event.data.time)<=300000?event.data:null;
}
