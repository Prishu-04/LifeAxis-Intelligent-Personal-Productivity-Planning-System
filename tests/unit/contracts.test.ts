import { expect, it } from 'vitest';
import { entitySchemas } from '../../src/domain/entities';
import { enums } from '../../src/domain/enums';
import { instant, localDate } from '../../src/domain/time';
import { syntheticDomain } from '../fixtures/synthetic';

it('keeps task completion and topic mastery distinct', () => {
  expect(enums.task_status.safeParse('mastered').success).toBe(false);
  expect(enums.topic_status.safeParse('done').success).toBe(false);
  expect(enums.task_priority.safeParse('P0').success).toBe(false);
});

it('separates UTC instants and valid local dates', () => {
  expect(localDate.parse('2028-02-29')).toBe('2028-02-29');
  expect(localDate.safeParse('2027-02-29').success).toBe(false);
  expect(localDate.safeParse(syntheticDomain.created_at).success).toBe(false);
  for (const value of ['2027-01-01', '2027-01-01T00:00:00', '2027-01-01T00:00:00+05:30']) {
    expect(instant.safeParse(value).success).toBe(false);
  }
});

it('accepts a local version zero and normalizes names', () => {
  expect(entitySchemas.domains.parse({ ...syntheticDomain, name: '  Synthetic example ' })).toEqual(syntheticDomain);
});

it.each([
  { workspace_id: 'bad' }, { name: '  ' }, { name: 'x'.repeat(201) },
  { version: -1 }, { version: 0.5 }, { version: Number.MAX_SAFE_INTEGER + 1 },
  { _local_rev: 2 }, { owner_id: syntheticDomain.id },
])('rejects invalid or extra record fields %o', patch => {
  expect(entitySchemas.domains.safeParse({ ...syntheticDomain, ...patch }).success).toBe(false);
});
