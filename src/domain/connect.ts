import {z} from 'zod';
import {uuid} from './ids';

export const capability=z.enum(['calendar.read','calendar.write','mail.metadata','repository.read','tasks.read','files.read']);
export const resource=z.strictObject({kind:z.enum(['calendar','mailbox','repository','task_list','file']),external_id:z.string().min(1).max(256),label:z.string().min(1).max(120)});
export const permissions=capability.array().min(1).max(6).refine(v=>new Set(v).size===v.length);
const provider=z.string().regex(/^[a-z][a-z0-9-]{0,30}$/);
export const connectCommand=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('authorize'),provider,scopes:permissions,target:uuid.optional()}),
  z.strictObject({action:z.literal('refresh'),id:uuid}),
  z.strictObject({action:z.literal('disconnect'),id:uuid,confirm:z.literal(true)}),
]);
export const directorySchema=z.strictObject({
  providers:z.array(z.strictObject({id:provider,label:z.string(),capabilities:permissions})),
  accounts:z.array(z.strictObject({id:uuid,provider,label:z.string(),scopes:permissions,resources:resource.array(),
    last_success:z.string().nullable(),status:z.enum(['connected','syncing','stale','reauthorize','retry','failed','queued']),
    retry_at:z.string().nullable(),problem:z.enum(['expired','rate_limit','unavailable']).nullable()}))
});
export type Directory=z.infer<typeof directorySchema>;
export type Capability=z.infer<typeof capability>;
export type Resource=z.infer<typeof resource>;
export const descriptions:Record<Capability,string>={'calendar.read':'Read calendars','calendar.write':'Change calendar events','mail.metadata':'Read mail headers','repository.read':'Read repositories','tasks.read':'Read task lists','files.read':'Read selected files'};
