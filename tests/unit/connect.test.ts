import {it,expect} from 'vitest';
import {createHmac} from 'node:crypto';
import {nonce,vault,signedDelivery} from '../../src/lib/server/connect-vault';
import {registry} from '../../src/lib/server/providers';
import {connectCommand} from '../../src/domain/connect';

it('rotates keys, binds envelopes to accounts and rejects tampering',()=>{
  const old=nonce(),active=nonce(),first=vault(old),rotated=vault(active,old);
  const encrypted=first.seal('synthetic','account-a');
  expect(encrypted).not.toEqual(first.seal('synthetic','account-a'));
  expect(rotated.open(encrypted,'account-a')).toBe('synthetic');
  expect(()=>rotated.open(encrypted,'account-b')).toThrow();
  expect(()=>rotated.open(encrypted+'xx','account-a')).toThrow();
  const next=rotated.seal('synthetic','account-a');
  expect(()=>first.open(next,'account-a')).toThrow();
  expect(vault(active).open(next,'account-a')).toBe('synthetic');
  expect(()=>vault('short')).toThrow();
});
it('requires fresh signed deliveries and rejects altered bodies',()=>{
  const key=nonce(),id=crypto.randomUUID(),time=Date.now();
  const raw=JSON.stringify({actor:id,workspace:id,connection:id,delivery:id,time});
  const sig=createHmac('sha256',key).update(raw).digest('hex');
  expect(signedDelivery(raw,sig,key)?.delivery).toBe(id);
  expect(signedDelivery(raw+' ',sig,key)).toBeNull();expect(signedDelivery(raw,sig,key,time+300001)).toBeNull();
});
it('exposes no test providers on hosted origins and refuses caller redirects or excessive scopes',()=>{
  expect(registry('https://example.com').size).toBe(0);
  const start={action:'authorize',provider:'fixture',scopes:['calendar.read']};
  expect(connectCommand.safeParse({...start,redirect:'https://example.com'}).success).toBe(false);
  expect(connectCommand.safeParse({...start,scopes:['calendar.read','calendar.read']}).success).toBe(false);
  expect(connectCommand.safeParse({...start,scopes:['mail.send']}).success).toBe(false);
});
