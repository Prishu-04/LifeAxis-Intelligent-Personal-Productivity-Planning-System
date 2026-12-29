import { expect, test } from '@playwright/test';
import { healthResponse } from '../../src/lib/server/health';

test('loads a credential-free shell without external requests', async ({ page, baseURL }) => {
  const external: string[] = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) return route.continue();
    external.push(url.origin);
    return route.abort();
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'LifeAxis' })).toBeVisible();
  await expect(page.getByText(/Development preview/)).toBeVisible();
  await expect(page.locator('button, a')).toHaveCount(0);
  for (const colorScheme of ['dark', 'light'] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.getByRole('main')).toHaveCSS('background-color',
      colorScheme === 'dark' ? 'rgb(16, 20, 28)' : 'rgb(244, 247, 251)');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect(external).toEqual([]);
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
