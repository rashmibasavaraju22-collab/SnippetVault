const { test, expect } = require('@playwright/test');
const { loginAs } = require('./helpers');

// Problems that first-time testers ran into. Each test keeps one of them fixed.

async function newUser(page, request, name) {
  const res = await request.post('/api/v1/auth/register', { data: { username: name, email: `${name}@example.com`, password: 'Sup3rSecret!' } });
  const { token } = (await res.json()).data;
  await page.addInitScript((t) => localStorage.setItem('sv_token', t), token);
  return token;
}
const addToCart = (request, token, productId) =>
  request.post('/api/v1/cart/items', { headers: { authorization: `Bearer ${token}` }, data: { productId } });

test('reloading the checkout page keeps you on it', async ({ page, request }) => {
  const token = await newUser(page, request, 'reload_ron');
  await addToCart(request, token, 1);
  await page.goto('/checkout');
  await expect(page.getByRole('button', { name: /^Pay/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /^Pay/ })).toBeVisible();
  await expect(page).toHaveURL(/\/checkout$/);
});

test('"Buy now" goes to checkout even when the item is already in the cart', async ({ page, request }) => {
  const token = await newUser(page, request, 'buynow_bea');
  await addToCart(request, token, 1);
  await page.goto('/product/1');
  await page.getByRole('button', { name: /Buy now/ }).click();
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.locator('.toast.error')).toHaveCount(0);
});

test('a price over the limit is explained in dollars', async ({ page }) => {
  await loginAs(page, 'seller');
  await page.goto('/sell/new');
  await page.locator('input[inputmode=decimal]').fill('999');
  await page.getByRole('button', { name: 'Publish listing' }).click();
  await expect(page.locator('.field-error', { hasText: '$500' })).toBeVisible();
  await expect(page.locator('.field-error', { hasText: '50000' })).toHaveCount(0);
});

test('the title field shows a character counter', async ({ page }) => {
  await loginAs(page, 'seller');
  await page.goto('/sell/new');
  await page.getByPlaceholder(/^e\.g\./).fill('abc');
  await expect(page.getByText('3 of 120 characters')).toBeVisible();
});

test('code is shown without joined characters (<- stays <-)', async ({ page }) => {
  await page.goto('/product/1');
  await page.locator('.codeblock code').waitFor();
  const ligatures = await page.locator('.codeblock code').evaluate((e) => getComputedStyle(e).fontVariantLigatures);
  expect(ligatures).toBe('none');
});

test('on a phone the dashboard keeps the Edit and Delete buttons in view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, 'seller');
  await page.goto('/sell');
  const edit = page.locator('tbody tr').first().getByRole('link', { name: 'Edit' });
  await expect(edit).toBeVisible();
  const box = await edit.boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(390);
});

test('an empty earnings chart says why it is empty', async ({ page, request }) => {
  await newUser(page, request, 'newbie_nia');
  await page.goto('/sell');
  await expect(page.getByText('No sales in the last 30 days yet')).toBeVisible();
});

test.describe('leftovers from the first round of testing', () => {
  test('there is one search box, and on Browse the results follow what you type', async ({ page }) => {
    await page.goto('/browse');
    await expect(page.getByRole('searchbox')).toHaveCount(1);
    const box = page.getByRole('searchbox', { name: 'Search the store' });
    await box.fill('retry');
    await expect(page).toHaveURL(/q=retry/);
    await expect(page.locator('.product-card')).toHaveCount(1);
    await page.getByRole('button', { name: /Clear filters|retry/ }).first().click();
    await expect(box).toHaveValue('');
  });

  test('the search box follows the Back button', async ({ page }) => {
    await page.goto('/browse?q=jwt');
    const box = page.getByRole('searchbox', { name: 'Search the store' });
    await expect(box).toHaveValue('jwt');
    await page.goto('/browse?q=retry');
    await expect(box).toHaveValue('retry');
    await page.goBack();
    await expect(box).toHaveValue('jwt');
  });

  test('on a phone the title comes first, then the buy box, then the code', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/product/1');
    await page.locator('.codeblock').waitFor();
    const top = (sel) => page.locator(sel).first().evaluate((e) => e.getBoundingClientRect().top + scrollY);
    const [title, buy, code] = [await top('h1'), await top('.buy-box'), await top('.codeblock')];
    expect(title).toBeLessThan(buy);
    expect(buy).toBeLessThan(code);
  });

  test('on a desktop the buy box stays beside the page', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/product/1');
    const [h1, buy] = [await page.locator('h1').boundingBox(), await page.locator('.buy-box').boundingBox()];
    expect(buy.x).toBeGreaterThan(h1.x + h1.width - 1);
  });

  test('the language is shown with its proper name, and one review shows plain stars', async ({ page }) => {
    await page.goto('/product/1');
    await expect(page.locator('.facts dd').first()).toHaveText('JavaScript');
    await expect(page.locator('.review .rating-text')).toHaveCount(0);
  });

  test('a declined card scrolls the error into view on a phone', async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 700 });
    const token = await newUser(page, request, 'decline_dee');
    await addToCart(request, token, 1);
    await page.goto('/checkout');
    await page.locator('input[autocomplete=cc-name]').fill('Dee Decline');
    await page.locator('input[autocomplete=cc-number]').fill('4000000000000002');
    await page.locator('input[autocomplete=cc-exp]').fill('1230');
    await page.locator('input[autocomplete=cc-csc]').fill('123');
    await page.getByRole('button', { name: /^Pay/ }).click();
    const box = page.locator('.error-box');
    await expect(box).toContainText('declined');
    await expect(box).toBeInViewport({ ratio: 1 });
  });

  test('seeded demo data has varied reviews and some downloads', async ({ request }) => {
    const list = (await (await request.get('/api/v1/products?limit=24')).json()).data;
    let withDownloads = 0;
    for (const p of list.filter((x) => x.salesCount > 0).slice(0, 8)) {
      if ((await (await request.get(`/api/v1/products/${p.id}`)).json()).data.downloads > 0) withDownloads += 1;
    }
    expect(withDownloads).toBeGreaterThan(0);
    for (const p of list.filter((x) => x.ratingCount > 1).slice(0, 6)) {
      const comments = (await (await request.get(`/api/v1/products/${p.id}/reviews`)).json()).data.map((r) => r.comment);
      expect(new Set(comments).size, `product ${p.id}`).toBe(comments.length);
    }
  });
});

test.describe('sessions and passwords', () => {
  test('changing your password keeps you logged in and ends the old token', async ({ page, request }) => {
    // Log in through the real form (an init script would put the old token back on every reload).
    const reg = await request.post('/api/v1/auth/register', { data: { username: 'pw_pete', email: 'pw_pete@example.com', password: 'Sup3rSecret!' } });
    const oldToken = (await reg.json()).data.token;
    await page.goto('/login');
    await page.locator('.auth input[type=email]').fill('pw_pete@example.com');
    await page.locator('.auth input[type=password]').fill('Sup3rSecret!');
    await page.locator('.auth form button').click();
    await expect(page.locator('.user-btn')).toBeVisible();
    await page.goto('/profile');
    await page.getByLabel('New password').fill('EvenBetter#2');
    await page.getByLabel('Current password').fill('Sup3rSecret!');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.locator('.toast', { hasText: 'Profile saved' })).toBeVisible();

    await page.reload();                       // still signed in with the fresh token
    await expect(page.locator('.user-btn')).toBeVisible();
    const old = await request.get('/api/v1/auth/me', { headers: { authorization: `Bearer ${oldToken}` } });
    expect(old.status()).toBe(401);            // the token from before the change is dead
  });
});
