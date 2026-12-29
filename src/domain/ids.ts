import { z } from 'zod';

export const uuid = z.uuid().brand<'UUID'>();
export type UUID = z.infer<typeof uuid>;
export interface IdGenerator {
  next(): UUID;
}
