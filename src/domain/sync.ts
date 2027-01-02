import { z } from 'zod';
import { recordsSchema,snapshotSchema,validateLinks,type Snapshot } from './archive';
import { entitySchemas,workspaceSchema } from './entities';
import { uuid,type UUID } from './ids';
import { instant,type Instant } from './time';

const types=recordsSchema.keyof();
export const syncType=z.union([types,z.literal('workspaces')]);
export type SyncType=z.infer<typeof syncType>;
export const mutation=z.strictObject({entity_type:syncType,record_id:uuid,base_version:z.int().nonnegative(),
  expected_local_revision:z.int().positive(),action:z.enum(['create','update','delete','restore']),
  fields:z.record(z.string(),z.unknown()).optional(),tombstone:z.literal(true).optional()});
export type Change=z.infer<typeof mutation>;
export const pushPage=z.strictObject({schema_version:z.literal(1),batch_id:uuid,device_id:uuid,page:z.int().min(0).max(999),
  pages:z.int().min(1).max(1000),operations:mutation.array().min(1).max(100)}).refine(v=>v.page<v.pages);
export type PushPage=z.infer<typeof pushPage>;
export const receipt=z.strictObject({batch_id:uuid,committed_cursor:z.string(),count:z.int().positive()});
export const remoteSchema=z.strictObject({entity_type:syncType,record_id:uuid,version:z.int().positive(),cursor:z.string(),
  action:z.enum(['upsert','delete']),record:z.record(z.string(),z.unknown())});
export type Remote=z.infer<typeof remoteSchema>;
export const pullPage=z.strictObject({schema_version:z.literal(1),changes:remoteSchema.array().max(100),next_cursor:z.string(),has_more:z.boolean()});
export const sessionSchema=z.object({user_id:uuid,email:z.email(),workspace_ids:uuid.array()});
export type Session=z.infer<typeof sessionSchema>;
export const enrollment=z.strictObject({id:uuid,consent:z.literal(true)});
export const outboxSchema=z.strictObject({batch_id:uuid,device_id:uuid,workspace_id:uuid,order:z.int(),created_at:instant,operations:mutation.array().min(1)});
export type Outbox=z.infer<typeof outboxSchema>;
export const syncMeta=z.strictObject({owner:uuid,device:uuid,order:z.int(),cursor:z.string(),versions:z.record(uuid,z.int().positive()),
  pending:z.int().nonnegative(),paused:z.boolean(),last:instant.nullable(),conflicts:remoteSchema.array()});
export type SyncMeta=z.infer<typeof syncMeta>;
export type Row=Snapshot['workspace']|Snapshot['records'][keyof Snapshot['records']][number];
export type Item={entity_type:SyncType;row:Row};
export function entries(data:Snapshot):Item[]{
  const rows:Item[]=[{entity_type:'workspaces',row:data.workspace}];
  for(const key of types.options)for(const row of data.records[key])rows.push({entity_type:key,row});
  return rows;
}
export function parseRow(type:SyncType,input:unknown,id:UUID,workspace:UUID):Row {
  const row=type==='workspaces'?workspaceSchema.parse(input):entitySchemas[type].parse(input);
  if(row.id!==id||('workspace_id' in row?row.workspace_id:row.id)!==workspace)throw Error('Invalid workspace scope.');
  return row;
}
export function reconstruct(items:Iterable<Item>):Snapshot {
  const records:Record<string,Row[]>={};for(const key of types.options)records[key]=[];
  let workspace:Row|undefined;
  for(const {row,entity_type} of items){if(entity_type==='workspaces')workspace=row;else records[entity_type]!.push(row);}
  const result=snapshotSchema.parse({workspace,records});validateLinks(result);return result;
}
const reserved=new Set(['workspace_id','owner_id','id','version','created_at','updated_at','deleted_at']);
export function changeFor({entity_type,row}:Item,base_version:number,revision:number,restore=false):Change {
  const fields=Object.fromEntries(Object.entries(row).filter(([k])=>!reserved.has(k)));
  const common={record_id:row.id,entity_type,base_version,expected_local_revision:revision};
  if(!base_version)return {...common,action:'create',fields,...(row.deleted_at?{tombstone:true}:{})};
  return row.deleted_at?{...common,action:'delete'}:{...common,action:restore?'restore':'update',fields};
}
export function materialize(op:Change,old:Item|undefined,workspace:UUID,at:Instant):Item {
  const {fields,entity_type,record_id,action}=op;
  if(old?.entity_type && old.entity_type!==entity_type)throw Error('Type mismatch.');
  if((!old)!==(action==='create')||!!old?.row.deleted_at!==(action==='restore')||!!fields!==(action!=='delete')||
    (op.tombstone&&action!=='create')||Object.keys(fields??{}).some(k=>reserved.has(k)))throw Error('Invalid action.');
  const row=parseRow(entity_type,{...old?.row,...fields,...(entity_type==='workspaces'?{owner_id:null}:{workspace_id:workspace}),id:record_id,
    created_at:old?.row.created_at??at,updated_at:at,deleted_at:action==='delete'||op.tombstone?at:null,version:(old?.row.version??0)+1},record_id,workspace);
  return {entity_type,row};
}
export function paginate(batch:Outbox):PushPage[]{
  const chunks:Change[][]=[];let chunk:Change[]=[],size=0;
  for(const op of batch.operations){const bytes=new TextEncoder().encode(JSON.stringify(op)).length;
    if(bytes>1500000)throw Error('An individual record is too large to sync. Export a private backup.');
    if(chunk.length===100||size+bytes>1500000){chunks.push(chunk);chunk=[];size=0;}
    chunk.push(op);size+=bytes;
  }
  chunks.push(chunk);
  return chunks.map((operations,page)=>pushPage.parse({schema_version:1,batch_id:batch.batch_id,device_id:batch.device_id,operations,page,pages:chunks.length}));
}
