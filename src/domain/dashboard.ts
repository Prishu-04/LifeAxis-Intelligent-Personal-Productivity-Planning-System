import { z } from 'zod';

export const widgets = {
  timeline: 'Timeline', priorities: 'Top priorities', availability: 'Remaining availability',
  deadlines: 'Upcoming deadlines', inbox: 'Inbox', study: 'Study progress',
  focus: 'Focus time', planning: 'Plan work', targets: 'Daily targets',
} as const;

const widget = z.enum(widgetsToKeys());
function widgetsToKeys() {
  return Object.keys(widgets).filter((id): id is keyof typeof widgets => Object.hasOwn(widgets,id));
}
export const breakpoint = z.enum(['desktop','tablet','mobile']);
export type Breakpoint = z.infer<typeof breakpoint>;
export const layoutSchema = z.array(z.strictObject({
  id: widget, size: z.enum(['standard','wide']), hidden: z.boolean(),
})).length(widget.options.length).refine(rows => new Set(rows.map(r=>r.id)).size===rows.length,'Duplicate widget.')
  .refine(rows=>rows.some(r=>!r.hidden),'Keep at least one widget visible.');
export type Layout = z.infer<typeof layoutSchema>;
export const dashboardSchema = z.strictObject({desktop:layoutSchema,tablet:layoutSchema,mobile:layoutSchema});

export function defaultLayout(screen: Breakpoint): Layout {
  const ids = [...widget.options];
  if(screen==='mobile') ids.unshift(...ids.splice(ids.indexOf('priorities'),1));
  return ids.map(id=>({id,size:'standard',hidden:id==='targets'}));
}

export function defaultDashboard() {
  return {desktop:defaultLayout('desktop'),tablet:defaultLayout('tablet'),mobile:defaultLayout('mobile')};
}

export function moveWidget(layout:Layout, from:number, to:number) {
  const item=layout[from];
  if(!item || !layout[to] || from===to) return layout;
  const next=[...layout];
  next.splice(from,1);
  next.splice(to,0,item);
  return next;
}
