import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { healthResponse } from '../../src/lib/server/health';

async function onboard(page: import('@playwright/test').Page) {
  await page.goto('/');
  await expect(page.getByLabel('Time zone')).toHaveValue('Asia/Kolkata');
  await page.getByRole('button',{name:'Create workspace'}).click();
  await expect(page.getByRole('heading',{name:'Today',exact:true})).toBeVisible();
}

test('loads a credential-free shell without external requests', async ({ page, baseURL }) => {
  const external: string[] = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) return route.continue();
    external.push(url.origin);
    return route.abort();
  });
  await onboard(page);
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  await expect(page.getByText('Sample data')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  for (const colorScheme of ['dark', 'light'] as const) {
    if (colorScheme === 'light') await page.getByRole('button', { name: 'Switch to light mode' }).click();
    await expect(page.locator('body')).toHaveCSS('background-color',
      colorScheme === 'dark' ? 'rgb(16, 20, 28)' : 'rgb(244, 247, 251)');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/${test.info().project.name}-${colorScheme}.png`, animations: 'disabled', fullPage: (page.viewportSize()?.width ?? 0) >= 768 });
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
    expect.soft(violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
  }
  await page.reload();
  await expect(page.getByRole('button', { name: 'Switch to dark mode' })).toBeVisible();
  expect(external).toEqual([]);
});

test('navigates with the responsive controls and searches by keyboard', async ({ page, viewport }) => {
  await onboard(page);
  if (viewport && viewport.width >= 1280) {
    await page.getByLabel('Collapse sidebar').click();
    await expect(page.locator('aside')).toHaveCSS('width', '72px');
    await page.getByLabel('Expand sidebar').click();
  } else if (viewport && viewport.width >= 768) {
    await page.getByLabel('Open navigation').click();
  } else await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('link', { name: 'Settings', exact: true }).last().click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.keyboard.type('calendar');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/calendar$/);
  if (viewport?.width === 768) await page.getByLabel('Open navigation').click();
  await expect(page.getByRole('link', { name: 'Calendar', exact: true })).toHaveAttribute('aria-current', 'page');
});

test('traps focus, restores the trigger and persists confirmed long titles', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await onboard(page);
  const trigger = page.getByRole('button', { name: 'Quick add' });
  await expect(trigger).toHaveCSS('transition-duration', '0s');
  await trigger.focus();
  await page.keyboard.press('Enter');
  const input = page.getByLabel('Task title');
  await expect(input).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByLabel('Close', { exact: true })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('button', { name: 'Review draft' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Close', { exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Alt+q');
  await input.press('Enter');
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('Enter a task title.');
  const title = 'W'.repeat(200);
  await input.fill(title);
  await input.press('Enter');
  await page.getByRole('button',{name:'Save task'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('link', { name: 'All tasks' }).click();
  await expect(page.locator('.task-body').filter({hasText:title})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.reload();
  await expect(page.locator('.task-body').filter({hasText:title})).toBeVisible();
});

test('health returns only the v1 envelope with fresh request IDs', async ({ request }) => {
  const read = async () => {
    const response = await request.get('/api/v1/health');
    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control']).toContain('no-store');
    return healthResponse.parse(await response.json());
  };
  expect((await read()).request_id).not.toBe((await read()).request_id);
});
