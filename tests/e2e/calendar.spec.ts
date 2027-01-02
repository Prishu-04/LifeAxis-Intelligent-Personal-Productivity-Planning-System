import { expect,test,type Page } from '@playwright/test';

const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true});
async function setup(page:Page){
  await page.clock.setFixedTime(new Date('2027-01-05T04:00:00Z'));
  await page.goto('/');
  await page.getByLabel('Workspace name').fill('Synthetic planner');
  await button(page,'Create workspace').click();
  await expect(button(page,'Customize')).toBeVisible();
  await page.goto('/calendar');
  await button(page,'Quick event').click();
  await page.getByLabel('Quick event',{exact:true}).fill('Design review tomorrow at 10:00 for 60 min');
  await button(page,'Review event').click();
  await expect(page.getByLabel('Start',{exact:true})).toHaveValue('2027-01-06T10:00');
  await expect(page.getByLabel('Event title')).toHaveValue('Design review');
  await button(page,'Save event').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await button(page,'Week').click();
  const event=page.locator('.fc-timegrid-event').filter({hasText:'Design review'});
  await expect(event).toHaveCount(1);
  return event;
}

test('calendar keyboard and touch equivalents, preview, undo and persisted filters',async({page,hasTouch},info)=>{
  const event=await setup(page);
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
  await page.screenshot({path:info.outputPath('day.png')});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('drag to next day and resize on the time grid',async({page},info)=>{
  const event=await setup(page);
  await event.scrollIntoViewIfNeeded();
  const width=await page.locator('.fc-timegrid-col[data-date="2027-01-06"]').evaluate(el=>el.getBoundingClientRect().width);
  const height=await page.locator('.fc-timegrid-slot[data-time="10:00:00"]').first().evaluate(el=>el.getBoundingClientRect().height);
  async function drag(resize:boolean){
    const box=(await event.boundingBox())!;
    const x=box.x+box.width/2,y=resize?box.y+box.height-2:box.y+10;
    await page.mouse.move(x,y);await page.mouse.down();
    await page.mouse.move(x+(resize?0:width),y+(resize?height:0),{steps:15});
    await expect(page.locator('.fc-event-mirror').first()).toBeVisible();
    await page.screenshot({path:info.outputPath(resize?'resize.png':'drag.png')});
    await page.mouse.up();
  }
  await drag(false);
  await expect(event.locator('.cal-event')).toHaveAttribute('title',/01-07 10:00.*11:00/);
  await drag(true);
  await expect(event.locator('.cal-event')).toHaveAttribute('title',/01-07 10:00.*11:30/);
  await page.reload();
  await expect(event).toHaveCount(1);
  await expect(event.locator('.cal-event')).toHaveAttribute('title',/01-07 10:00.*11:30/);
});
