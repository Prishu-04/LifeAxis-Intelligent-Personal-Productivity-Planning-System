// Synthetic display examples. Kept out of repositories, imports and analytics.
export const priorities = [
  { title: 'Review graph algorithms', tag: 'Study', time: '45 min', done: true, tone: 'violet' },
  { title: 'Draft research abstract', tag: 'Research', time: '1 hr', done: false, tone: 'blue' },
  { title: 'Build dashboard prototype', tag: 'Projects', time: '1 hr 30 min', done: false, tone: 'teal' },
];
export const blocks = [
  ['09:00', 'Data structures lecture', '09:00 – 10:00', 'Fixed', 'blue'],
  ['10:15', 'Graph algorithms', '10:15 – 11:00', 'Flexible', 'violet'],
  ['11:15', 'Research writing', '11:15 – 12:15', 'Flexible', 'teal'],
  ['12:15', 'Lunch break', '12:15 – 13:15', 'Protected', 'amber'],
  ['13:30', 'Dashboard prototype', '13:30 – 15:00', 'Flexible', 'blue'],
] as const;
export const roadmaps = [
  ['Data structures & algorithms', 18, 30, 'violet'],
  ['Machine learning', 14, 40, 'blue'],
  ['System design', 4, 16, 'teal'],
] as const;
export const deadlines = [
  ['Lab report', 'University', 'Today, 5 PM', 'rose'],
  ['Abstract submission', 'Research', 'Jan 5', 'amber'],
  ['Prototype review', 'Projects', 'Jan 8', 'blue'],
] as const;
