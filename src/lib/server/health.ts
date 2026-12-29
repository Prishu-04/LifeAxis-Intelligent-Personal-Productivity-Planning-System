import { z } from 'zod';
import { uuid } from '../../domain/ids';

export const healthResponse = z.strictObject({
  data: z.strictObject({ status: z.literal('ok'), api_version: z.literal('v1') }),
  request_id: uuid,
});
