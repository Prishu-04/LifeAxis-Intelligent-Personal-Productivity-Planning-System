export const groups = {
  Planner: ['Calendar', 'Tasks', 'Planning', 'Focus', 'Goals'],
  Workspaces: ['Study', 'University', 'Research', 'Projects', 'Career'],
} as const;
export const destinations = ['Today', 'Inbox', ...groups.Planner, ...groups.Workspaces, 'Settings'] as const;
export type Destination = typeof destinations[number];
const pages = [...destinations, 'Habits', 'Fitness', 'Journal', 'Analytics', 'Money', 'Travel', 'Onboarding'];

export function sectionFor(path: string) {
  const root = path.split('/')[1];
  if (root === 'today' || root === '') return 'Home';
  if (root === 'inbox') return 'Inbox';
  if (root === 'settings') return 'Settings';
  for (const [section, names] of Object.entries(groups)) {
    if (names.some(name => name.toLowerCase() === root)) return section;
  }
}

export function routeTitle(path: string[]) {
  if (path.length === 1) return pages.find(name => name.toLowerCase() === path[0]);
  if (path.length === 2 && path[1]?.trim()) {
    if (path[0] === 'study') return 'Study roadmap';
    if (path[0] === 'research') return 'Paper details';
  }
}
