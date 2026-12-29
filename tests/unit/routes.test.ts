import { expect, it } from 'vitest';
import { destinations, groups, routeTitle } from '../../src/features/preview/routes';

it('resolves shells and preview links with only the two specified detail routes', () => {
  for (const name of [...Object.values(groups).flat(), ...destinations, 'Onboarding', 'Money', 'Travel']) {
    expect(routeTitle([name.toLowerCase()])).toBe(name);
  }
  expect(routeTitle(['study', 'example'])).toBe('Study roadmap');
  expect(routeTitle(['research', 'example'])).toBe('Paper details');
  expect(routeTitle(['tasks', 'example'])).toBeUndefined();
  expect(routeTitle(['unknown'])).toBeUndefined();
});
