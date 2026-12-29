import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function onboard(page: Page) {
  await page.goto('/');
  await expect(page.getByLabel('Workspace name')).toBeVisible();
  await page.screenshot({path:`test-results/${test.info().project.name}-setup.png`,fullPage:true});
  await page.getByRole('button',{name:'Create workspace'}).click();
  await expect(page.getByText('Your inbox is clear.',{exact:false})).toBeVisible();
}
async function draft(page: Page, text: string) {
  await page.getByRole('button',{name:'Quick add'}).click();
  await page.getByLabel('Task title').fill(text);
  await page.getByRole('button',{name:'Review draft'}).click();
}

test('offline navigation, task CRUD, checklist, completion, trash and recovery',async ({page,context}) => {
  await onboard(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Offline',{exact:true})).toBeVisible();
  await draft(page,'Read notes tomorrow for 30 min');
  await expect(page.getByLabel('Task title')).toHaveValue('Read notes');
  await expect(page.getByLabel('Due date')).not.toHaveValue('');
  await expect(page.getByLabel('Estimate (minutes)')).toHaveValue('30');
  await page.getByLabel('Top three today').selectOption('1');
  await page.getByRole('button',{name:'Checklist item'}).click();
  await page.getByLabel('Checklist item 1').fill('Outline');
  await page.getByRole('button',{name:'Save task'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('link',{name:'All tasks'}).click();
  await expect(page.getByRole('heading',{name:'Tasks',exact:true})).toBeVisible();
  await page.getByText('Read notes',{exact:true}).click();
  await page.getByLabel('Task title').fill('Edited notes');
  await page.getByLabel('Complete item 1').check();
  await page.getByRole('button',{name:'Save task'}).click();
  await expect(page.getByText(/1\/1 checked/)).toBeVisible();
  await page.reload();
  await page.getByLabel('Complete Edited notes').check();
  await page.getByLabel('Undo completion Edited notes').uncheck();
  await page.getByLabel('Trash Edited notes').click();
  await page.getByRole('button',{name:'Move to trash'}).click();
  await expect(page.getByText('Edited notes',{exact:true})).toHaveCount(0);
  await page.reload();
  await page.getByLabel('Show',{exact:true}).selectOption('trash');
  await page.getByRole('button',{name:'Restore'}).click();
  await page.getByLabel('Show',{exact:true}).selectOption('all');
  await expect(page.getByText('Edited notes',{exact:true})).toBeVisible();
  await expect(page.evaluate(async () => (await caches.keys()).length)).resolves.toBeGreaterThan(0);
});

test('backup validation, new workspace restore and switching to the original',async ({page}) => {
  await onboard(page);
  await draft(page,'Practice at 6');
  await expect(page.getByText(/Confirm the date/)).toBeVisible();
  await expect(page.getByLabel('Due date')).toHaveValue('');
  await page.getByRole('button',{name:'Save task'}).click();
  await expect(page.getByText('Practice at 6')).toBeVisible();
  await page.goto('/settings');
  await page.getByLabel('Workspace name').fill('Original');
  await page.getByRole('button',{name:'Save settings'}).click();
  await expect(page.getByText('Settings saved on this device.')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button',{name:'Export JSON'}).click();
  const json = await readFile(await (await download).path(),'utf8');
  expect(json).not.toContain('_local_rev');
  await page.getByText('Import a LifeAxis backup').click();
  const upload = (text: string) => page.getByLabel(/JSON backup/).setInputFiles({name:'sample.json',mimeType:'application/json',buffer:Buffer.from(text)});
  await upload(json.replace('Practice','Corrupted'));
  await expect(page.getByText(/Checksum mismatch/)).toBeVisible();
  await upload(json);
  await expect(page.getByText(/Restore preview/)).toBeVisible();
  await page.getByRole('button',{name:'Restore as new workspace'}).click();
  await expect(page.getByText('Original (restored)',{exact:true})).toBeVisible();
  await expect(page.getByText('Practice at 6')).toBeVisible();
  await page.goto('/settings');
  const picker = page.getByLabel('Switch workspace');
  await picker.selectOption({value:await picker.locator('option').filter({hasText:/Original ·/}).getAttribute('value') ?? ''});
  await expect(page.getByText('Original',{exact:true})).toBeVisible();
});
