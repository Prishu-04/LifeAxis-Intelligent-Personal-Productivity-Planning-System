export const groups = {
  Plan: ['Today', 'Tasks', 'Calendar', 'Focus', 'Planning', 'Goals'],
  Work: ['Study', 'University', 'Research', 'Projects', 'Career'],
  Life: ['Habits', 'Fitness', 'Journal'],
  Review: ['Analytics', 'Settings'],
};
export const destinations = ['Today', 'Tasks', 'Calendar', 'Focus', 'Planning', 'Study', 'University', 'Goals', 'Research', 'Projects', 'Career', 'Settings'];
const pages = [...Object.values(groups).flat(), 'Money', 'Travel', 'Onboarding'];

export function routeTitle(path: string[]) {
  if (path.length === 1) return pages.find(name => name.toLowerCase() === path[0]);
  if (path.length === 2 && path[1]?.trim()) {
    if (path[0] === 'study') return 'Study roadmap';
    if (path[0] === 'research') return 'Paper details';
  }
}
