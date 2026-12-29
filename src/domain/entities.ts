import { z } from 'zod';
import { commonColumns, title } from './schemas/common';

// Register complete row shapes only as their feature contracts are introduced.
export const entitySchemas = {
  domains: commonColumns.extend({
    name: title,
    slug: z.string().trim().min(1),
    color: z.string().trim().min(1),
    sort_order: z.int(),
    active: z.boolean(),
  }),
};

export type EntityMap = { [K in keyof typeof entitySchemas]: z.infer<(typeof entitySchemas)[K]> };
export type RecordType = keyof EntityMap;
export type WritableFields<T extends RecordType> = Omit<EntityMap[T], keyof z.infer<typeof commonColumns>>;
