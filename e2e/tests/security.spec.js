const { test, expect } = require('@playwright/test');
const { apiToken } = require('./helpers');

// Sellers write the code and text that other people's browsers display. Anything they type must show up as text.
const PAYLOADS = [
  '<img src=x onerror="window.__xss=1">',
  '</code></pre><script>window.__xss=1</script>',
  '<svg onload="window.__xss=1">',
  '"><iframe srcdoc="<script>parent.__xss=1</script>">',
  '<a href="javascript:window.__xss=1">x</a>',
];

test('stored XSS: hostile titles, descriptions and code never execute', async ({ page, request }) => {
  const token = await apiToken(request, 'seller');
  const ids = [];
  for (const [i, payload] of PAYLOADS.entries()) {
    const res = await request.post('/api/v1/products', {
      headers: { authorization: `Bearer ${token}` },
      data: { title: `XSS probe ${i} ${payload}`, description: `probe description ${payload}`, language: i % 2 ? 'html' : 'javascript', categoryId: 1, priceCents: 100, code: `${payload}\n${payload}\nconsole.log(1)`, tags: ['probe'] },
    });
    expect(res.status(), await res.text()).toBe(201);
    ids.push((await res.json()).data.id);
  }

  let dialogs = 0;
  page.on('dialog', (d) => { dialogs += 1; d.dismiss(); });
  await page.addInitScript((t) => localStorage.setItem('sv_token', t), token);
  for (const path of ['/', '/browse?q=probe', '/sell', ...ids.map((id) => `/product/${id}`)]) {
    await page.goto(path);
    await page.waitForTimeout(400);
  }

  expect(dialogs).toBe(0);
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  expect(await page.locator('img[src="x"], svg[onload], iframe').count()).toBe(0);
  // The first probe's page must show its payload as plain text.
  await page.goto(`/product/${ids[0]}`);
  await expect(page.locator('.codeblock code')).toContainText('<img src=x onerror=');
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
});

test('the code of a paid listing is never in a public response (BR1)', async ({ request }) => {
  const res = await request.get('/api/v1/products/1');
  const { data } = await res.json();
  expect(data.code ?? '').toBe('');
  expect(data.preview.split('\n').length).toBeLessThanOrEqual(8);
});

test('security headers are present and the framework is not advertised', async ({ request }) => {
  const res = await request.get('/');
  const h = res.headers();
  expect(h['content-security-policy']).toContain("default-src 'self'");
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['x-powered-by']).toBeUndefined();
});
