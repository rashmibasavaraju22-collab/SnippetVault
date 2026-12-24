const { test, expect } = require('@playwright/test');
const { loginAs, PASSWORD } = require('./helpers');

test.describe.configure({ mode: 'serial' });

test.describe('visitor', () => {
  test('browses, searches and sees only a preview of the code', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.product-card').first()).toBeVisible();
    await page.locator('input[aria-label="Search the store"]').fill('retry');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/browse\?q=retry/);
    await expect(page.locator('.product-card')).toHaveCount(1);

    await page.locator('.product-card').click();
    await expect(page.locator('.codeblock.locked')).toBeVisible();
    await expect(page.getByText('Buy this snippet to unlock the full code')).toBeVisible();
  });

  test('no-match search shows an empty state, price filter and sort work', async ({ page }) => {
    await page.goto('/browse?q=zzzznothing');
    await expect(page.locator('.empty')).toBeVisible();
    await page.goto('/browse?minPrice=500&maxPrice=900&sort=price_asc'); // prices in cents
    await expect(page.locator('.product-card').first()).toBeVisible();
    const prices = (await page.locator('.product-card .price').allInnerTexts()).map((t) => Number(t.replace('$', '')));
    expect(prices.length).toBeGreaterThan(0);
    for (const p of prices) expect(p >= 5 && p <= 9).toBe(true);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  test('protected pages send a visitor to the login page; unknown pages say so', async ({ page }) => {
    for (const path of ['/cart', '/library', '/sell', '/orders', '/profile', '/admin']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login/);
    }
    await page.goto('/nowhere/at/all');
    await expect(page.getByText('Page not found')).toBeVisible();
  });

  test('wrong password and invalid sign-up show plain messages', async ({ page }) => {
    await page.goto('/login');
    await page.locator('.auth input[type=email]').fill('buyer@snippetvault.test');
    await page.locator('.auth input[type=password]').fill('wrong-password');
    await page.locator('.auth form button').click();
    await expect(page.locator('.error-box')).toContainText('Invalid email or password');

    await page.goto('/register');
    await page.locator('.auth form button').click();
    await expect(page.locator('.field-error')).toHaveText([
      'Use 3 to 30 letters, digits, _ or -', 'Enter a valid email address', 'Password must be at least 8 characters',
    ]);
  });
});

test.describe('buyer', () => {
  test('a declined card keeps the cart; a good card buys and unlocks the code', async ({ page }) => {
    await loginAs(page, 'buyer');
    await page.goto('/cart');
    await expect(page.locator('.cart-item')).toHaveCount(1);
    await page.getByRole('button', { name: 'Go to checkout' }).click();

    await page.getByRole('button', { name: /^Pay/ }).click(); // empty form
    await expect(page.locator('.field-error').first()).toBeVisible();

    const fill = async (card) => {
      await page.locator('input[autocomplete=cc-name]').fill('Ada Lovelace');
      await page.locator('input[autocomplete=cc-number]').fill(card);
      await page.locator('input[autocomplete=cc-exp]').fill('1230');
      await page.locator('input[autocomplete=cc-csc]').fill('123');
    };
    await fill('4000000000000002');
    await page.getByRole('button', { name: /^Pay/ }).click();
    await expect(page.locator('.error-box')).toContainText('declined');

    await fill('4242424242424242');
    await page.getByRole('button', { name: /^Pay/ }).click();
    await expect(page.locator('.receipt')).toBeVisible();

    await page.getByRole('link', { name: 'Open my library' }).click();
    await expect(page.locator('.lib-item')).toHaveCount(3); // two seeded purchases plus this one
    await expect(page.locator('.codeblock:not(.locked)')).toBeVisible();
  });

  test('can review a purchased snippet, and the review shows up', async ({ page }) => {
    await loginAs(page, 'buyer');
    await page.goto('/browse?q=JWT');
    await page.locator('.product-card').first().click();
    await expect(page.locator('.review-form')).toBeVisible();
    await page.locator('.star-input button').nth(3).click();
    await page.locator('.review-form textarea').fill('Worked first time.');
    await page.getByRole('button', { name: 'Post review' }).click();
    await expect(page.locator('.review', { hasText: 'Worked first time.' })).toBeVisible();
  });

  test('cannot open the edit form of a listing that belongs to someone else', async ({ page }) => {
    await loginAs(page, 'buyer');
    await page.goto('/sell/1/edit');
    await expect(page.getByText('You can only edit your own listings')).toBeVisible();
    await expect(page.locator('form.form')).toHaveCount(0);
  });

  test('a buyer is kept out of the admin area', async ({ page }) => {
    await loginAs(page, 'buyer');
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe('seller', () => {
  test('form errors are plain English', async ({ page }) => {
    await loginAs(page, 'seller');
    await page.goto('/sell/new');
    await page.getByRole('button', { name: 'Publish listing' }).click();
    const errors = await page.locator('.field-error').allInnerTexts();
    expect(errors).toEqual(expect.arrayContaining(['Use at least 3 characters', 'Use at least 10 characters', 'This field is required']));
    for (const e of errors) expect(e).not.toMatch(/expected|Too small|Invalid input/);
  });

  test('creates a draft, publishes it, edits it and deletes it', async ({ page }) => {
    await loginAs(page, 'seller');
    await page.goto('/sell/new');
    await page.getByPlaceholder(/^e\.g\./).fill('E2E sleep helper');
    await page.locator('textarea').first().fill('Promise based sleep helper used by the e2e tests.');
    await page.locator('textarea.code-input').fill('const sleep = (ms) => new Promise((r) => setTimeout(r, ms));\nawait sleep(100);');
    await expect(page.getByText(/Detected from your code/)).toBeVisible(); // language guess
    await page.getByLabel(/Draft/).check();
    await page.getByRole('button', { name: 'Save draft' }).click();

    const row = page.locator('tr', { hasText: 'E2E sleep helper' });
    await expect(row.locator('.badge-pill')).toHaveText('draft');
    await row.getByRole('button', { name: 'Publish' }).click();
    await expect(row.locator('.badge-pill')).toHaveText('published');

    await row.getByRole('link', { name: 'Edit' }).click();
    await page.getByPlaceholder(/^e\.g\./).fill('E2E sleep helper v2');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('heading', { name: 'E2E sleep helper v2' })).toBeVisible();

    await page.goto('/sell');
    const row2 = page.locator('tr', { hasText: 'E2E sleep helper v2' });
    await row2.getByRole('button', { name: 'Delete' }).click();
    await row2.getByRole('button', { name: 'Sure?' }).click(); // two-step confirm
    await expect(row2).toHaveCount(0);
  });
});

test.describe('free checkout and profile', () => {
  test('a new user gets a free snippet without paying and can download it', async ({ page }) => {
    await page.goto('/register');
    await page.locator('.auth input').nth(0).fill('e2e_user');
    await page.locator('.auth input[type=email]').fill('e2e_user@example.com');
    await page.locator('.auth input[type=password]').fill('Sup3rSecret!');
    await page.locator('.auth form button').click();
    await expect(page.locator('.user-btn')).toBeVisible();

    await page.goto('/browse?free=true');
    await page.locator('.product-card').first().click();
    await page.getByRole('button', { name: /Get it free/ }).click();
    await expect(page.getByText('nothing to pay')).toBeVisible();
    await page.getByRole('button', { name: 'Get my snippets' }).click();
    await expect(page.locator('.receipt')).toBeVisible();

    await page.getByRole('link', { name: 'Open my library' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download' }).click();
    expect((await download).suggestedFilename()).toMatch(/\.\w+$/);
  });

  test('changing the email needs the current password', async ({ page }) => {
    await loginAs(page, 'buyer');
    await page.goto('/profile');
    await page.locator('input[type=email]').fill('buyer-new@example.com');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.locator('.field-error').first()).toContainText('Current password');
  });

  test('theme choice survives a reload', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Switch to light mode/ }).click();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });
});

test.describe('admin', () => {
  test('sees statistics, suspends a user who then cannot log in, keeps the last admin', async ({ page }) => {
    await loginAs(page, 'admin');
    await page.goto('/admin');
    await expect(page.locator('.stat')).toHaveCount(4);

    await page.getByRole('tab', { name: 'Users' }).click();
    await page.getByLabel('Search users').fill('devon');
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await page.getByRole('button', { name: 'Suspend' }).click();
    await expect(page.getByRole('button', { name: 'Reactivate' })).toBeVisible();

    await page.getByLabel('Search users').fill('admin');
    await page.getByRole('button', { name: 'Remove admin' }).click();
    await expect(page.locator('.toast.error')).toContainText('at least one active admin');

    const res = await page.request.post('/api/v1/auth/login', { data: { email: 'devon@snippetvault.test', password: PASSWORD } });
    expect(res.status()).toBe(403);
    expect((await res.json()).error.message).toMatch(/suspended/i);
  });

  test('removes and restores a listing', async ({ page }) => {
    await loginAs(page, 'admin');
    await page.goto('/admin');
    await page.getByRole('tab', { name: 'Listings' }).click();
    const first = page.locator('tbody tr').first();
    await first.getByRole('button', { name: 'Remove' }).click();
    await expect(first.locator('.badge-pill')).toHaveText('removed');
    await first.getByRole('button', { name: 'Restore' }).click();
    await expect(first.locator('.badge-pill')).toHaveText('published');
  });
});
