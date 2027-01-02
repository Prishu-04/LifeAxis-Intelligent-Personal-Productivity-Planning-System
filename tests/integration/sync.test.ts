import 'fake-indexeddb/auto';
import { it,expect } from 'vitest';
import { LocalRepository,revisionSum } from '../../src/lib/repository';
import { initialWorkspace,newId,backup,writeTask,restore } from '../../src/features/local/service';
import { blankTask } from '../../src/domain/planner';
import { materialize,paginate,type Remote } from '../../src/domain/sync';
import { clock } from '../fixtures/synthetic';

async function setup(){
  const data=initialWorkspace(),owner=newId(),id=data.workspace.id;
  const repo=new LocalRepository(id,clock);await repo.initialize(data);
  await writeTask(repo,await repo.snapshot(),undefined,blankTask('Synthetic original'));
  const state=await repo.snapshot();expect(state.sync).toBeUndefined();
  await repo.enroll(owner,revisionSum(state));
  const {head}=await repo.syncHead(owner);
  await repo.acknowledge(owner,head!);
  return {owner,id,repo,head:head!,task:state.records.tasks[0]!};
}
it('keeps consent and queued operations out of exports and restores',async()=>{
  const {repo,owner,task}=await setup();await repo.pauseSync(true);
  await writeTask(repo,await repo.snapshot(),task,'delete');
  await expect(repo.syncHead(owner)).rejects.toThrow();await repo.pauseSync(false);
  await expect(repo.syncHead(newId())).rejects.toThrow();
  const head=(await repo.syncHead(owner)).head!;
  expect(head.operations[0]).toMatchObject({base_version:1,action:'delete'});
  const json=await backup(repo);expect(json).not.toContain(owner);
  const copy=new LocalRepository(await restore(json),clock);expect((await copy.snapshot()).sync).toBeUndefined();copy.close();repo.close();
});
it.each([true,false])('retains offline changes across restart and resolves stale edits, cloud=%s',async useCloud=>{
  const {repo,owner,id,task,head}=await setup();
  const op=head.operations.find(o=>o.record_id===task.id)!;
  const original=materialize(op,undefined,id,clock.now());
  const remote=materialize({...op,action:'update',base_version:1,fields:{...op.fields,title:'Synthetic cloud'}},original,id,clock.now());
  await writeTask(repo,await repo.snapshot(),task,blankTask('Synthetic local'));
  const batch=(await repo.syncHead(owner)).head!;repo.close();
  const next=new LocalRepository(id,clock);expect((await next.syncHead(owner)).head).toEqual(batch);
  const changes:Remote[]=[{entity_type:'tasks',record_id:task.id,version:2,cursor:`${id}.11`,record:remote.row,action:'upsert'}];
  expect(await next.receive(owner,'',changes)).toBe(false);
  const s=await next.snapshot();expect(s.records.tasks[0]?.title).toBe('Synthetic local');
  await next.receive(owner,'',changes,{order:s.sync!.order,revision:revisionSum(s),useCloud});
  expect((await next.snapshot()).records.tasks[0]?.title).toBe(useCloud?'Synthetic cloud':'Synthetic local');
  expect((await next.syncHead(owner)).head?.operations[0]?.base_version).toBe(useCloud?undefined:2);next.close();
});
it('rejects stale consent, reserved fields and duplicate outbox IDs atomically',async()=>{
  const {repo,owner,head,task,id}=await setup();
  expect(paginate({...head,operations:Array(201).fill(head.operations[0])}).map(p=>p.operations.length)).toEqual([100,100,1]);
  expect(()=>materialize({...head.operations[0]!,fields:{owner_id:owner}},undefined,id,clock.now())).toThrow();
  await expect(repo.enroll(owner,0)).rejects.toThrow();
  const s=await repo.snapshot();
  const batch={workspace_id:id,operation_id:newId(),operations:[{entity_type:'tasks',record_id:task.id,expected_local_revision:s.revisions[task.id]!,base_version:0,action:'delete'}]} as const;
  await repo.commit(batch);await expect(repo.commit(batch)).rejects.toThrow();expect((await repo.snapshot()).sync?.pending).toBe(1);repo.close();
});
