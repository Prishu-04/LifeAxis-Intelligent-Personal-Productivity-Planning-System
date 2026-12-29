import { z } from 'zod';
import { uuid } from '../ids';
import { instant } from '../time';

export const title = z.string().trim().min(1).max(200);
export const version = z.int().nonnegative();
export const commonColumns = z.strictObject({
  id: uuid,
  workspace_id: uuid,
  version,
  created_at: instant,
  updated_at: instant,
  deleted_at: instant.nullable(),
});
