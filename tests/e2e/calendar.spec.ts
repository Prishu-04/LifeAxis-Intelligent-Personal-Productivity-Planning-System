import { expect,test,type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true});
async function setup(page:Page,scanEmpty=false){
  await page.clock.setFixedTime(new Date('2027-01-05T04:00:00Z'));
  await page.goto('/');
  await page.getByLabel('Workspace name').fill('Synthetic planner');
  await button(page,'Create workspace').click();
  await expect(button(page,'Customize')).toBeVisible();
  await page.goto('/calendar');
  await expect(page.locator('.fc-timegrid-slot').first()).toBeAttached();
  if(scanEmpty){
    const empty=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
    expect(empty.violations.map(v=>[v.id,v.nodes[0]?.target])).toEqual([]);
  }
  await button(page,'Quick event').click();
  await page.getByLabel('Quick event',{exact:true}).fill('Design review tomorrow at 10:00 for 60 min');
  await button(page,'Review event').click();
  await expect(page.getByLabel('Start',{exact:true})).toHaveValue('2027-01-06T10:00');
  await expect(page.getByLabel('Event title')).toHaveValue('Design review');
  await button(page,'Save event').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await button(page,'Week').click();
  const event=page.locator('.fc-timegrid-event:not(.fc-event-mirror)').filter({hasText:'Design review'});
  await expect(event).toHaveCount(1);
  return event;
}

test('calendar keyboard and touch equivalents, preview, undo and persisted filters',async({page,hasTouch},info)=>{
  const event=await setup(page,true);
  await page.screenshot({path:info.outputPath('week.png')});
  if(hasTouch) await event.tap(); else {await event.focus();await page.keyboard.press('Enter');}
  const start=page.getByLabel('Start',{exact:true}),end=page.getByLabel('End (exclusive for all-day)');
  await start.fill('2027-01-07T11:15');
  await expect(end).toHaveValue('2027-01-07T12:15');
  await end.fill('2027-01-07T12:45');
  await button(page,'Save event').click();
  await expect(event.locator('.cal-event')).toHaveAttribute('title',/01-07 11:15.*12:45/);
  await button(page,'Undo').click();
  await expect(event.locator('.cal-event')).toHaveAttribute('title',/01-06 10:00.*11:00/);
  await button(page,'Move events').click();
  await page.getByRole('dialog').getByRole('checkbox').check();
  await button(page,'Preview moves').click();
  await page.screenshot({path:info.outputPath('preview.png')});
  await button(page,'Apply moves').click();
  await expect(event.locator('.cal-event')).toHaveAttribute('title',/01-07 10:00/);
  await button(page,'Year').click();
  await expect(page.locator('.fc-multimonth-month')).toHaveCount(12);
  await button(page,'Agenda').click();
  await page.getByLabel('Calendar date').fill('2027-01-07');
  await button(page,'Filters').click();
  await page.getByLabel('Event type').selectOption('fixed');
  await page.reload();
  await expect(page.getByLabel('Calendar date')).toHaveValue('2027-01-07');
  await expect(page.locator('.cal-agenda')).toContainText('No events');
  await page.getByText(/Clear filters/).click();
  await expect(page.locator('.cal-agenda button')).toHaveCount(1);
  await button(page,'Day').click();
  await expect(event).toHaveCount(1);
  const row=page.locator('.fc-scroller-liquid-absolute [role="row"][tabindex="0"]').first();
  await row.focus();
  await expect(row).toBeFocused();
  const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(scan.violations.map(v=>[v.id,v.nodes[0]?.target])).toEqual([]);
  await page.screenshot({path:info.outputPath('day.png')});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('occurrence replacement, series scope and undo preserve the series anchor',async({page})=>{
  await setup(page);
  await button(page,'Month').click();
  await button(page,'Add event').click();
  await page.getByLabel('Event title').fill('Synthetic series');
  await page.getByLabel('Start',{exact:true}).fill('2027-01-05T14:00');
  await page.getByLabel('Recurrence rule (RFC 5545 subset)').fill('FREQ=DAILY;COUNT=3');
  await button(page,'Save event').click();
  const rows=page.locator('.fc-event').filter({hasText:'Synthetic series'});
  await expect(rows).toHaveCount(3);
  await rows.nth(1).click();
  await page.getByLabel('Start',{exact:true}).fill('2027-01-08T12:00');
  await button(page,'Save event').click();
  const moved=page.locator('[data-date="2027-01-08"] .fc-event').filter({hasText:'Synthetic series'});
  await expect(moved).toHaveCount(1);
  await expect(rows).toHaveCount(3);
  await moved.click();
  await page.getByLabel('Apply edit to').selectOption('series');
  await expect(page.getByLabel('Start',{exact:true})).toHaveValue('2027-01-05T14:00');
  await page.getByLabel('Event title').fill('Revised series');
  await button(page,'Save event').click();
  await expect(page.locator('.fc-event').filter({hasText:'Revised series'})).toHaveCount(2);
  await button(page,'Undo').click();
  await expect(rows).toHaveCount(3);
  await expect(moved).toHaveCount(1);
});

test('a hidden commitment rejects a task slot and a corrected draft saves once',async({page},info)=>{
  await setup(page);
  await button(page,'Add event').click();
  await page.getByLabel('Event title').fill('Synthetic seminar');
  await page.getByLabel('Kind',{exact:true}).selectOption('fixed');
  await button(page,'Save event').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await button(page,'Daily targets').click();
  await button(page,'Add work').click();
  await page.getByLabel('Work title').fill('Synthetic reading');
  await button(page,'Save work').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await button(page,'Filters').click();
  await page.getByLabel('Event type').selectOption('flexible');
  await button(page,'Tasks to schedule').click();
  await page.locator('[data-task]').filter({hasText:'Synthetic reading'}).click();
  await button(page,'Save event').click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Synthetic seminar');
  await page.screenshot({path:info.outputPath('conflict.png')});
  await page.getByLabel('Start',{exact:true}).fill('2027-01-05T12:00');
  await button(page,'Save event').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.fc-event').filter({hasText:'Synthetic reading'})).toHaveCount(1);
  await button(page,'Smart reschedule').click();
  await page.getByLabel('Scheduling strategy').selectOption('keep');
  await expect(page.getByRole('dialog')).toContainText('Already scheduled or locked');
  await page.keyboard.press('Escape');
});

test('drag to next day and resize on the time grid',async({page},info)=>{
  const event=await setup(page);
  await event.evaluate(el=>el.scrollIntoView({inline:'center',block:'center',behavior:'instant'}));
  const width=await page.locator('.fc-timegrid-col[data-date="2027-01-06"]').evaluate(el=>el.getBoundingClientRect().width);
  const height=await page.locator('.fc-timegrid-slot[data-time="10:00:00"]').first().evaluate(el=>el.getBoundingClientRect().height*2);
  async function drag(resize:boolean){
    const box=(await event.boundingBox())!;
    const x=box.x+box.width/2,y=resize?box.y+box.height-2:box.y+6;
    await page.mouse.move(x,y);await page.mouse.down();
    await page.mouse.move(x+(resize?0:width),y+(resize?height:0),{steps:15});
    await expect(page.locator('.fc-event-mirror').first()).toBeVisible();
    await page.screenshot({path:info.outputPath(resize?'resize.png':'drag.png')});
    await page.mouse.up();
    await expect(page.locator('.fc-event-mirror')).toHaveCount(0);
  }
  await drag(false);
  await expect(event.locator('.cal-event')).toHaveAttribute('title',/01-07 10:00.*11:00/);
  await drag(true);
  await expect(event.locator('.cal-event')).toHaveAttribute('title',/01-07 10:00.*11:30/);
  await page.reload();
  await expect(event).toHaveCount(1);
  await expect(event.locator('.cal-event')).toHaveAttribute('title',/01-07 10:00.*11:30/);
});
