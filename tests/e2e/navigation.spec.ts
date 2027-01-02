import { test, expect, type Page } from '@playwright/test';
import { groups } from '../../src/features/preview/routes';

async function onboard(page:Page) {
  await page.goto('/');
  await page.getByLabel('Workspace name').fill('Synthetic navigation');
  await page.getByRole('button',{name:'Create workspace'}).click();
  await expect(page.getByRole('heading',{name:'Today',exact:true})).toBeVisible();
}

async function fits(page:Page) {
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),page.url()).toBe(true);
}

test('grouped destinations, detail parents, history and reduced motion',async({page,viewport},info)=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await onboard(page);
  const width=viewport!.width;
  const drawer=width>=768 && width<1024;
  const trigger=(name:string)=>page.getByRole('button',{name:drawer?'Open navigation':name,exact:true});
  await expect(page.locator('.route-view')).toHaveCSS('animation-name','none');
  await trigger('Planner').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(trigger('Planner')).toBeFocused();
  for(const [group,names] of Object.entries(groups)) {
    for(const name of names) {
      await trigger(group).click();
      await page.getByRole('dialog').getByRole('link',{name,exact:true}).click();
      await expect(page).toHaveURL(new RegExp(`/${name.toLowerCase()}$`));
      await expect(page.locator('main h1').first()).toBeVisible();
      await fits(page);
    }
  }
  for(const parent of ['study','research']) {
    await page.goto(`/${parent}/synthetic`);
    await page.getByRole('navigation',{name:'Breadcrumb'}).getByRole('link').click();
    await expect(page).toHaveURL(new RegExp(`/${parent}$`));
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/${parent}/synthetic$`));
  }
  if(width===1440) await page.setViewportSize({width:1280,height:800});
  await page.goto('/today');
  await trigger('Workspaces').click();
  await expect(page.getByRole('dialog').getByRole('link',{name:'Study',exact:true})).toBeVisible();
  if(width<768) {
    const extra=await page.getByRole('dialog').evaluate(dialog=>dialog.clientHeight-(dialog.firstElementChild?.clientHeight??0));
    expect(extra).toBeLessThanOrEqual(2);
  }
  await fits(page);
  await page.screenshot({path:info.outputPath(`navigation-${page.viewportSize()!.width}.png`),animations:'disabled'});
});

test('local inbox, keyboard task search and offline navigation',async({page,context,viewport})=>{
  await onboard(page);
  await page.keyboard.press('Alt+q');
  await page.getByLabel('Task title').fill('Synthetic navigation review');
  await page.getByRole('button',{name:'Review draft'}).click();
  await page.getByRole('button',{name:'Save task'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  if(viewport!.width===768) await page.getByLabel('Open navigation').click();
  await page.getByRole('link',{name:'Inbox',exact:true}).click();
  await expect(page.locator('main h1')).toHaveText('Inbox');
  await expect(page.locator('.task-body')).toContainText('Synthetic navigation review');
  await page.keyboard.press('Control+k');
  await page.getByLabel('Pages and tasks').fill('Synthetic navigation review');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog',{name:'Edit task'})).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Meta+k');
  await page.getByLabel('Pages and tasks').fill('Connect');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('unavailable');
  await page.keyboard.press('Escape');
  await fits(page);
});
