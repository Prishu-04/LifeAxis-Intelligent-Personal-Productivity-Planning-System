import { expect, it } from 'vitest';
import { destinations, groups, routeTitle, sectionFor } from '../../src/features/preview/routes';

it('maps every working destination and detail link to its shell section', () => {
  expect(sectionFor('/')).toBe('Home');
  expect(sectionFor('/today')).toBe('Home');
  expect(sectionFor('/inbox')).toBe('Inbox');
  expect(sectionFor('/settings')).toBe('Settings');
  for (const [section,names] of Object.entries(groups)) {
    for(const name of names) expect(sectionFor(`/${name.toLowerCase()}`)).toBe(section);
  }
  for(const path of ['/study/example','/research/example']) expect(sectionFor(path)).toBe('Workspaces');
  expect(new Set(destinations).size).toBe(13);
  expect(sectionFor('/habits')).toBeUndefined();
});

it('resolves shells and preview links with only the two specified detail routes', () => {
  for (const name of [...Object.values(groups).flat(), ...destinations, 'Onboarding', 'Money', 'Travel']) {
    expect(routeTitle([name.toLowerCase()])).toBe(name);
  }
  expect(routeTitle(['study', 'example'])).toBe('Study roadmap');
  expect(routeTitle(['research', 'example'])).toBe('Paper details');
  expect(routeTitle(['tasks', 'example'])).toBeUndefined();
  expect(routeTitle(['unknown'])).toBeUndefined();
});
