import type { EntityMap } from './entities';
import type { Instant } from './time';

export type Session=EntityMap['focus_sessions'];
export function elapsed(session:Session,at:number,from=-Infinity) {
  return session.intervals.reduce((ms,p)=>ms+Math.max(0,Math.min(at,p.end_at?Date.parse(p.end_at):at)-Math.max(from,Date.parse(p.start_at))),0);
}
export function transition(s:Session,action:'pause'|'resume'|'end',at:Instant) {
  if(s.ended_at || (action==='pause' && s.status!=='running') || (action==='resume' && s.status!=='paused')) throw Error('Session state changed.');
  const intervals=s.intervals.map(p=>p.end_at?p:{...p,end_at:at});
  if(action==='resume') intervals.push({start_at:at,end_at:null});
  const status:Session['status']=action==='end'?'completed':action==='pause'?'paused':'running';
  return {intervals,status,ended_at:action==='end'?at:null};
}
