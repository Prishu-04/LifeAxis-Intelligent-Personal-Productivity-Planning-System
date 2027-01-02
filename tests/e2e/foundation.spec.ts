import { expect, test, type Page } from '@playwright/test';

async function createSyntheticWorkspace(page: Page) {
  await page.goto('/');
  await page.getByLabel('Workspace name').fill('Synthetic workspace');
  await expect(page.getByLabel('Week starts')).toHaveValue('1');
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.getByText('Your inbox is clear.', { exact: false })).toBeVisible();
}

test('empty and sample Today workspaces use only synthetic records', async ({ page }, info) => {
  await createSyntheticWorkspace(page);
  async function capture(state: string) {
    await page.evaluate(() => document.fonts.ready);
    const original=page.viewportSize()!;
    const sizes=info.project.name==='desktop'?[original,{width:1280,height:800},{width:1920,height:1080}]:[original];
    for(const size of sizes){
      await page.setViewportSize(size);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({path:info.outputPath(`today-${size.width}-${state}.png`), animations:'disabled', fullPage:true});
    }
    await page.setViewportSize(original);
  }
  await capture('empty');
  await page.getByRole('button',{name:'Quick add'}).click();
  await page.getByLabel('Task title').fill('Outline synthetic research demo tomorrow for 30 min');
  await page.getByRole('button',{name:'Review draft'}).click();
  await page.getByLabel('Top three today').selectOption('1');
  await page.getByRole('button',{name:'Save task'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Outline synthetic research demo',{exact:true}).first()).toBeVisible();
  await capture('sample');
});

test('calendar follows onboarding and persisted week-start changes', async ({page}) => {
  await createSyntheticWorkspace(page);
  for (const [value,weekday] of [['1','mon'],['7','sun'],['3','wed']] as const) {
    if(value!=='1') {
      await page.goto('/settings');
      await page.getByLabel('Week starts').selectOption(value);
      await page.getByRole('button',{name:'Save settings'}).click();
      await expect(page.getByText('Settings saved on this device.')).toBeVisible();
    }
    await page.goto('/settings');
    await expect(page.getByLabel('Week starts')).toHaveValue(value);
    await page.goto('/calendar?date=2027-01-06');
    await page.locator('.fc-timeGridWeek-button').click();
    const first = page.locator('.fc-col-header-cell').first();
    await expect.soft(first,`week should start on ${weekday}`).toHaveClass(new RegExp(`fc-day-${weekday}`));
    await page.locator('.fc-dayGridMonth-button').click();
    await expect.soft(first,`month should start on ${weekday}`).toHaveClass(new RegExp(`fc-day-${weekday}`));
  }
});
