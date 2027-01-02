import {test,expect} from '@playwright/test';
test('unconfigured sync stays local and private',async({page,request})=>{
  const response=await request.get('/api/v1/session');expect(response.status()).toBe(503);
  expect(response.headers()['cache-control']).toContain('no-store');
  await page.goto('/');await page.getByLabel('Workspace name').fill('Synthetic offline');
  await page.getByRole('button',{name:'Create workspace'}).click();await page.getByRole('button',{name:'Customize'}).waitFor();
  await page.goto('/settings');await page.getByRole('button',{name:'Open sync account'}).click();
  await expect(page.getByText(/Account linking is unavailable/)).toBeVisible();
  await page.getByText('Service availability',{exact:true}).click();
  await expect(page.getByText(/Gmail access has not been verified/)).toBeVisible();
  await expect(page.getByRole('button',{name:'Manage external accounts'})).toHaveCount(0);
  await expect(page.getByText(/Cloud sync is not configured/)).toBeVisible();
  await expect(page.getByRole('button',{name:'Enable sync and upload'})).toHaveCount(0);
});
