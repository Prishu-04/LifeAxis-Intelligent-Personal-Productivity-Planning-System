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
  await page.emulateMedia({colorScheme:'dark'});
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
      colorScheme === 'dark' ? 'rgb(9, 9, 15)' : 'rgb(246, 247, 251)');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/${test.info().project.name}-${colorScheme}.png`, animations: 'disabled', fullPage: (page.viewportSize()?.width ?? 0) >= 768 });
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
    expect.soft(violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
  }
  await page.reload();
  await expect(page.getByRole('button', { name: 'Switch to dark mode' })).toBeVisible();
  expect(external).toEqual([]);
});

test.describe('Pre-hydration appearance', () => {
test.use({serviceWorkers:'block'});
test('appearance follows system changes, persists overrides and applies before hydration', async ({page}) => {
  await page.emulateMedia({colorScheme:'light', reducedMotion:'no-preference'});
  await onboard(page);
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme','light');
  await page.emulateMedia({colorScheme:'dark'});
  await expect(root).toHaveAttribute('data-theme','dark');
  await page.goto('/settings');
  const theme = page.getByLabel('Theme on this device');
  await expect(theme).toHaveValue('system');
  await theme.selectOption('light');
  await page.getByLabel('Always reduce motion').check();
  await page.route('**/*.js*', route => route.abort());
  await page.reload();
  await expect(page.getByLabel('Theme on this device')).toHaveCount(0);
  await expect(root).toHaveAttribute('data-theme','light');
  await expect(root).toHaveAttribute('data-motion','reduce');
  await expect(page.locator('body')).toHaveCSS('background-color','rgb(246, 247, 251)');
  await page.unroute('**/*.js*');
  await page.reload();
  await expect(theme).toHaveValue('light');
  await expect(page.getByLabel('Always reduce motion')).toBeChecked();
  await page.getByRole('button',{name:'Quick add'}).click();
  await expect(page.getByRole('dialog')).toHaveCSS('animation-name','none');
  await page.keyboard.press('Escape');
  await theme.selectOption('system');
  await expect(root).toHaveAttribute('data-theme','dark');
  await page.getByLabel('Always reduce motion').uncheck();
  await page.getByRole('button',{name:'Quick add'}).click();
  await expect(page.getByRole('dialog')).toHaveCSS('animation-name','enter');
});
});

test('Aurora foregrounds, event labels and controls meet AA contrast thresholds', async ({page}) => {
  await page.goto('/');
  await page.getByLabel('Workspace name').waitFor();
  for (const colorScheme of ['light','dark'] as const) {
    await page.emulateMedia({colorScheme});
    await expect(page.locator('html')).toHaveAttribute('data-theme',colorScheme);
    const failures = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      const failures: string[] = [];
      function luminance(token:string) {
        const hex = style.getPropertyValue(`--${token}`).trim();
        if (!/^#([a-f0-9]{3}|[a-f0-9]{6})$/i.test(hex)) throw Error(`${token}: ${hex}`);
        const rgb = hex.length===4 ? hex.slice(1).replace(/./g,'$&$&') : hex.slice(1);
        function channel(i:number) {
          const c=parseInt(rgb.slice(i,i+2),16)/255;
          return c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4;
        }
        return .2126*channel(0)+.7152*channel(2)+.0722*channel(4);
      }
      function check(a:string,b:string,min=4.5) {
        const x=luminance(a), y=luminance(b);
        const ratio=(Math.max(x,y)+.05)/(Math.min(x,y)+.05);
        if(ratio<min) failures.push(`${a}/${b} ${ratio}`);
      }
      for(const bg of ['color-bg','color-surface','color-raised','rail']) {
        for(const fg of ['text','muted','primary','secondary','accent','success','danger','info','warning']) check(`color-${fg}`,bg);
        for(const fg of ['control','color-focus']) check(fg,bg,3);
      }
      check('color-action','color-on-action');
      check('color-primary','color-primary-text');
      for(const kind of ['fixed','protected','flexible','actual']) check(`event-${kind}`,'event-ink');
      return failures;
    });
    expect(failures).toEqual([]);
  }
});

test('navigates with the responsive controls and searches by keyboard', async ({ page, viewport }) => {
  await onboard(page);
  if (viewport && viewport.width >= 1280) {
    await page.getByLabel('Collapse sidebar').click();
    await expect(page.locator('aside')).toHaveCSS('width', '80px');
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
  else await page.getByRole('button',{name:'Planner',exact:true}).click();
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
