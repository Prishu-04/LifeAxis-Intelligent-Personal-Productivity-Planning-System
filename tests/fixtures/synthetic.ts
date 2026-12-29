import { uuid, type IdGenerator } from '../../src/domain/ids';
import { instant, type Clock } from '../../src/domain/time';

export const clock: Clock = { now: () => instant.parse('2027-01-01T00:00:00Z') };
export const ids: IdGenerator = { next: () => uuid.parse('00000000-0000-4000-8000-000000000001') };
export const syntheticDomain = {
  id: ids.next(),
  workspace_id: uuid.parse('00000000-0000-4000-8000-000000000002'),
  version: 0,
  created_at: clock.now(),
  updated_at: clock.now(),
  deleted_at: null,
  name: 'Synthetic example',
  slug: 'example',
  color: '#2DD4BF',
  sort_order: 0,
  active: true,
};
