const { test, expect } = require('@playwright/test');
const axe = require.resolve('axe-core');
const { loginAs } = require('./helpers');

// WCAG 2.1 A and AA, every page, both themes. A violation fails the build.
// The app's CSP blocks injected scripts, so it is bypassed here only to let axe run.
test.use({ bypassCSP: true });
const PUBLIC = [['/', '.product-card'], ['/browse', '.product-card'], ['/product/1', '.codeblock'], ['/login', 'form'], ['/register', 'form'], ['/not-a-page', '.empty']];
const SELLER = [['/cart', '.empty, .cart-item'], ['/sell', 'table'], ['/sell/new', 'form'], ['/library', '.empty, .lib-item'], ['/profile', 'form']];
const ADMIN = [['/admin', '.stat']];

async function scan(page, path, ready) {
  await page.goto(path);
  await page.locator(ready).first().waitFor();
  await page.addScriptTag({ path: axe });
  const results = await page.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }));
  return results.violations.map((v) => `${v.id} (${v.impact}): ${v.help} -> ${v.nodes[0].target.join(' ')}`);
}

for (const theme of ['dark', 'light']) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => { await page.addInitScript((t) => localStorage.setItem('sv_theme', t), theme); });

    test('public pages have no axe violations', async ({ page }) => {
      for (const [path, ready] of PUBLIC) expect(await scan(page, path, ready), path).toEqual([]);
    });
    test('seller pages have no axe violations', async ({ page }) => {
      await loginAs(page, 'seller');
      for (const [path, ready] of SELLER) expect(await scan(page, path, ready), path).toEqual([]);
    });
    test('admin page has no axe violations', async ({ page }) => {
      await loginAs(page, 'admin');
      for (const [path, ready] of ADMIN) expect(await scan(page, path, ready), path).toEqual([]);
    });
  });
}

test('keyboard: a skip link is the first tab stop and jumps past the header', async ({ page }) => {
  await page.goto('/product/1');
  await page.locator('.codeblock').waitFor();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  const insideMain = await page.evaluate(() => !!document.activeElement.closest('main'));
  expect(insideMain).toBe(true);
});

test('no horizontal scrolling at 200% zoom (320 CSS px wide)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const path of ['/', '/browse', '/product/1', '/login']) {
    await page.goto(path);
    await page.waitForTimeout(500);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
});
