import 'fake-indexeddb/auto';
import { expect,it } from 'vitest';
import { calendarStamp,resolveTime,shiftBlock } from '../../src/domain/calendar';
import { events,iso,minute,span,type Block } from '../../src/domain/recurrence';
import { localDate } from '../../src/domain/time';
import { LocalRepository } from '../../src/lib/repository';
import { initialWorkspace,columns } from '../../src/features/local/service';
import { base,batch } from '../../src/features/local/planning';
import { clock } from '../fixtures/synthetic';

const zone='America/New_York';
function block(start:string,kind:Block['kind']='flexible'):Block {
  const at=resolveTime(start,zone);
  return {title:'Synthetic event',kind,status:'planned',start_at:iso(at),end_at:iso(at+60*minute),all_day:false,start_date:null,end_date:null,timezone:zone,domain_id:null,task_id:null,course_id:null,rule_id:null,occurrence_key:null,energy_demand:'normal',notes:null};
}

it('preserves elapsed duration over DST and rejects gaps and folds',()=>{
  const moved=shiftBlock(block('2027-03-13T01:30'),zone,1,0);
  expect(moved.start_at).toBe('2027-03-14T06:30:00.000Z');
  expect(moved.end_at).toBe('2027-03-14T07:30:00.000Z');
  for(const date of ['2027-03-14T02:30','2027-11-07T01:30'])expect(()=>resolveTime(date,zone)).toThrow(/ambiguous/);
  const day=shiftBlock({...moved,all_day:true,start_date:localDate.parse('2027-12-31'),end_date:localDate.parse('2028-01-02'),start_at:null,end_at:null},zone,1,0);
  expect([day.start_date,day.end_date]).toEqual(['2028-01-01','2028-01-03']);
});

it('indexes a moved exception by destination even before its original series starts',()=>{
  const data=initialWorkspace(),id=data.workspace.id;
  const rule={...columns(id),title:'Synthetic series',kind:'flexible' as const,timezone:zone,dtstart_local:'2027-05-04T12:00',duration_min:60,rule:'FREQ=DAILY;COUNT=2',domain_id:null,task_id:null,course_id:null,until_date:null};
  const occurrence_key=localDate.parse('2027-05-05');
  const row={...columns(id),...block('2027-04-01T11:00'),rule_id:rule.id,occurrence_key};
  data.records.recurrence_rules.push(rule);data.records.calendar_blocks.push(row);
  data.records.recurrence_exceptions.push({...columns(id),occurrence_key,rule_id:rule.id,action:'replace',replacement_block_id:row.id});
  const slot=span(row,zone);
  expect(events(data,slot.start,slot.end).map(e=>e.key)).toEqual([row.id]);
  expect(events(data,slot.start,Date.parse('2027-06-01T00:00Z'))).toHaveLength(2);
});

it('rolls back a conflicting batch, persists the inverse and rejects stale undo',async()=>{
  const data=initialWorkspace(),id=data.workspace.id;
  data.workspace.timezone=zone;
  const first={...columns(id),...block('2027-01-05T11:00')},second={...columns(id),...block('2027-01-05T14:00')};
  const locked={...columns(id),...block('2027-01-06T14:00','protected')};
  data.records.calendar_blocks.push(first,second,locked);
  const repo=new LocalRepository(id,clock);await repo.initialize(data);
  const original=await repo.snapshot();
  const move=async(rows:typeof first[],days:number)=>repo.editCalendar(calendarStamp(await repo.snapshot()),s=>batch(s,rows.map(row=>({...base(s,'calendar_blocks',row),action:'update',fields:block(`2027-01-0${5+days}T${row.id===second.id?'14':'11'}:00`)}))));
  await expect(move([first,second],1)).rejects.toThrow(/protected/);
  await expect(move([locked],2)).rejects.toThrow(/Locked/);
  expect(await repo.snapshot()).toEqual(original);
  const result=await move([first,second],2);
  repo.close();
  const copy=new LocalRepository(id,clock);
  await copy.undoCalendar(result.operation_id);
  expect((await copy.get('calendar_blocks',first.id))?.start_at).toBe(first.start_at);
  const state=await copy.snapshot();
  const edit=await copy.editCalendar(calendarStamp(state),s=>batch(s,[{...base(s,'calendar_blocks',first),action:'update',fields:{title:'Moved'}}]));
  await copy.transact(s=>batch(s,[{...base(s,'calendar_blocks',first),action:'update',fields:{title:'Newer'}}]));
  await expect(copy.undoCalendar(edit.operation_id)).rejects.toThrow(/changed/);
  expect((await copy.get('calendar_blocks',first.id))?.title).toBe('Newer');copy.close();
});

it('allows only an explicitly confirmed direct commitment edit and keeps actual time read-only',async()=>{
  const data=initialWorkspace(),id=data.workspace.id;
  const fixed={...columns(id),...block('2027-01-05T10:00','fixed')},actual={...columns(id),...block('2027-01-05T13:00','actual')};
  data.records.calendar_blocks.push(fixed,actual);
  const repo=new LocalRepository(id,clock);await repo.initialize(data);
  const update=async(row:typeof fixed,confirmed?:typeof id)=>repo.editCalendar(calendarStamp(await repo.snapshot()),s=>batch(s,[{...base(s,'calendar_blocks',row),action:'update',fields:{title:'Confirmed'}}]),confirmed);
  await expect(update(fixed)).rejects.toThrow(/Locked/);
  await expect(update(actual,actual.id)).rejects.toThrow(/Locked/);
  await update(fixed,fixed.id);
  expect((await repo.get('calendar_blocks',fixed.id))?.title).toBe('Confirmed');repo.close();
});
