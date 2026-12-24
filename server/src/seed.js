// Demo data: a few accounts, about 25 snippets, and a believable sales history.
// Runs only on an empty database (see index.js) or with `npm run seed`.
const bcrypt = require('bcryptjs');
const { transaction } = require('./db');
const { setTags } = require('./services/serializers');
const { recalcRating } = require('./services/ratings');

const PASSWORD = 'Password123';

const USERS = [
  ['admin', 'admin@snippetvault.test', 'admin'],
  ['seller', 'seller@snippetvault.test', 'user'],
  ['buyer', 'buyer@snippetvault.test', 'user'],
  ['maya_codes', 'maya@snippetvault.test', 'user'],
  ['devon', 'devon@snippetvault.test', 'user'],
  ['priya_dev', 'priya@snippetvault.test', 'user'],
  ['ada', 'ada@snippetvault.test', 'user'],
  ['linus', 'linus@snippetvault.test', 'user'],
  ['grace', 'grace@snippetvault.test', 'user'],
  ['alan', 'alan@snippetvault.test', 'user'],
  ['margaret', 'margaret@snippetvault.test', 'user'],
];
const REVIEWERS = ['ada', 'linus', 'grace', 'alan', 'margaret'];

// [seller, title, description, language, category slug, price in cents, tags, code]
const PRODUCTS = [
  ['seller', 'Debounce and throttle helpers', 'Two tiny, dependency-free helpers for rate-limiting event handlers, with cancel support.', 'javascript', 'web-frontend', 300, ['js', 'events', 'performance'],
`export function debounce(fn, ms = 200) {
  let timer;
  const wrapped = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
  wrapped.cancel = () => clearTimeout(timer);
  return wrapped;
}

export function throttle(fn, ms = 200) {
  let last = 0;
  return (...args) => {
    const now = Date.now();
    if (now - last >= ms) { last = now; fn(...args); }
  };
}`],
  ['seller', 'React useLocalStorage hook', 'A useState-style hook that persists to localStorage, survives JSON errors and syncs across tabs.', 'javascript', 'web-frontend', 500, ['react', 'hooks', 'storage'],
`import { useState, useEffect } from 'react';

export function useLocalStorage(key, initial) {
  const [value, setValue] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key)) ?? initial; }
    catch { return initial; }
  });
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);
  useEffect(() => {
    const onStorage = (e) => e.key === key && setValue(JSON.parse(e.newValue));
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key]);
  return [value, setValue];
}`],
  ['seller', 'Express async error wrapper', 'One small middleware that forwards rejected promises to your error handler so routes stay tidy.', 'javascript', 'backend-and-apis', 0, ['express', 'node', 'errors'],
`const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

// usage
app.get('/users/:id', asyncHandler(async (req, res) => {
  const user = await db.users.find(req.params.id);
  if (!user) return res.status(404).json({ error: 'Not found' });
  res.json(user);
}));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});`],
  ['seller', 'JWT auth middleware for Express', 'Verify a Bearer token, attach the user to the request, and fail with clean 401 responses.', 'javascript', 'backend-and-apis', 800, ['jwt', 'auth', 'express'],
`const jwt = require('jsonwebtoken');

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing token' });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

module.exports = requireAuth;`],
  ['seller', 'SQL pagination and search pattern', 'A safe, parameterised pagination query with total count, ready to adapt to any table.', 'sql', 'databases-and-sql', 400, ['sql', 'pagination', 'search'],
`-- page 3, 20 per page, optional search
SELECT id, title, created_at
FROM posts
WHERE (:q IS NULL OR title LIKE '%' || :q || '%')
ORDER BY created_at DESC, id DESC
LIMIT 20 OFFSET 40;

-- matching total for the pager
SELECT COUNT(*) AS total
FROM posts
WHERE (:q IS NULL OR title LIKE '%' || :q || '%');`],
  ['seller', 'Python retry decorator with backoff', 'Retry flaky calls with exponential backoff and jitter. Works on any function.', 'python', 'utilities', 700, ['python', 'retry', 'decorator'],
`import functools, random, time

def retry(times=3, base=0.5, exceptions=(Exception,)):
    def decorator(fn):
        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            for attempt in range(times):
                try:
                    return fn(*args, **kwargs)
                except exceptions:
                    if attempt == times - 1:
                        raise
                    time.sleep(base * 2 ** attempt + random.random() / 10)
        return wrapper
    return decorator

@retry(times=4)
def fetch():
    ...`],
  ['seller', 'Bash project backup script', 'Timestamped tar.gz backups with automatic pruning of the oldest copies.', 'bash', 'devops-and-shell', 0, ['bash', 'backup', 'cron'],
`#!/usr/bin/env bash
set -euo pipefail

SRC="\${1:-$HOME/projects}"
DEST="\${2:-$HOME/backups}"
KEEP=7

mkdir -p "$DEST"
tar -czf "$DEST/backup-$(date +%Y%m%d-%H%M%S).tar.gz" -C "$SRC" .
ls -1t "$DEST"/backup-*.tar.gz | tail -n +$((KEEP + 1)) | xargs -r rm --
echo "Backup done. Kept the latest $KEEP."`],
  ['seller', 'Jest test factory for API tests', 'Build realistic fixtures with overrides so tests stay short and readable.', 'javascript', 'testing', 600, ['jest', 'testing', 'fixtures'],
`let id = 0;

export const makeUser = (over = {}) => ({
  id: ++id,
  name: \`User \${id}\`,
  email: \`user\${id}@example.com\`,
  role: 'member',
  ...over,
});

export const makeOrder = (over = {}) => ({
  id: ++id,
  userId: makeUser().id,
  items: [{ sku: 'A1', qty: 2, priceCents: 1250 }],
  ...over,
});

test('admins can refund', () => {
  const admin = makeUser({ role: 'admin' });
  expect(canRefund(admin, makeOrder())).toBe(true);
});`],

  ['maya_codes', 'CSS fluid typography scale', 'A clamp()-based type scale that grows smoothly between phone and desktop widths.', 'css', 'web-frontend', 400, ['css', 'typography', 'responsive'],
`:root {
  --step-0: clamp(1rem, 0.95rem + 0.25vw, 1.125rem);
  --step-1: clamp(1.25rem, 1.15rem + 0.5vw, 1.5rem);
  --step-2: clamp(1.563rem, 1.35rem + 1.05vw, 2.25rem);
  --step-3: clamp(1.95rem, 1.5rem + 2.2vw, 3.2rem);
}
body { font-size: var(--step-0); line-height: 1.6; }
h1 { font-size: var(--step-3); line-height: 1.1; }
h2 { font-size: var(--step-2); }
h3 { font-size: var(--step-1); }`],
  ['maya_codes', 'Responsive CSS grid card layout', 'Auto-fitting card grid with no media queries and a sensible minimum card width.', 'css', 'web-frontend', 0, ['css', 'grid', 'layout'],
`.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 1.25rem;
  padding: 1.25rem;
}
.card {
  display: flex;
  flex-direction: column;
  gap: .75rem;
  padding: 1rem;
  border: 1px solid #e5e5e5;
  border-radius: 12px;
}
.card > :last-child { margin-top: auto; }`],
  ['maya_codes', 'Accessible modal dialog', 'A native <dialog> wrapper with focus return, Escape handling and click-outside close.', 'javascript', 'web-frontend', 900, ['a11y', 'dialog', 'ui'],
`export function openModal(dialog, opener) {
  dialog.showModal();
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => opener?.focus(), { once: true });
}

// <dialog id="confirm">
//   <form method="dialog">
//     <p>Delete this item?</p>
//     <button value="cancel">Cancel</button>
//     <button value="ok">Delete</button>
//   </form>
// </dialog>`],
  ['maya_codes', 'Fetch wrapper with timeout and JSON errors', 'A tiny fetch helper: base URL, JSON body, AbortController timeout and readable errors.', 'typescript', 'web-frontend', 600, ['fetch', 'typescript', 'api'],
`export async function api<T>(path: string, opts: RequestInit & { timeout?: number } = {}): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeout ?? 8000);
  try {
    const res = await fetch(\`/api\${path}\`, {
      ...opts,
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', ...opts.headers },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message ?? \`HTTP \${res.status}\`);
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}`],
  ['maya_codes', 'Binary search (iterative, edge cases handled)', 'A clean iterative binary search with the off-by-one cases handled and explained.', 'python', 'algorithms', 0, ['python', 'search', 'interview'],
`def binary_search(items, target):
    """Return the index of target in a sorted list, or -1."""
    lo, hi = 0, len(items) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if items[mid] == target:
            return mid
        if items[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1

assert binary_search([1, 3, 5, 7, 9], 7) == 3
assert binary_search([1, 3, 5], 4) == -1`],

  ['devon', 'Dockerfile for a Node app (multi-stage)', 'Small production image: build stage, prod dependencies only, non-root user and a healthcheck.', 'bash', 'devops-and-shell', 1200, ['docker', 'node', 'production'],
`FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
HEALTHCHECK CMD wget -qO- http://localhost:3000/health || exit 1
CMD ["node", "dist/index.js"]`],
  ['devon', 'GitHub Actions: test and build', 'CI workflow with dependency caching, a Node version matrix and a build artifact.', 'yaml', 'devops-and-shell', 800, ['github-actions', 'ci', 'yaml'],
`name: CI
on:
  push: { branches: [main] }
  pull_request:

jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix: { node: [20, 22] }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: \${{ matrix.node }}, cache: npm }
      - run: npm ci
      - run: npm test
      - run: npm run build`],
  ['devon', 'PostgreSQL upsert and soft delete', 'The three queries every app needs: insert-or-update, soft delete, and a view that hides deleted rows.', 'sql', 'databases-and-sql', 500, ['postgres', 'sql', 'upsert'],
`INSERT INTO settings (user_id, key, value)
VALUES ($1, $2, $3)
ON CONFLICT (user_id, key)
DO UPDATE SET value = EXCLUDED.value, updated_at = now();

UPDATE posts SET deleted_at = now() WHERE id = $1;

CREATE VIEW live_posts AS
SELECT * FROM posts WHERE deleted_at IS NULL;`],
  ['devon', 'Rate limiter (token bucket) in Node', 'An in-memory token bucket you can drop in front of any handler. No dependencies.', 'javascript', 'backend-and-apis', 1000, ['rate-limit', 'node', 'api'],
`function createLimiter({ capacity = 10, refillPerSec = 1 } = {}) {
  const buckets = new Map();
  return function allow(key) {
    const now = Date.now();
    const b = buckets.get(key) ?? { tokens: capacity, at: now };
    b.tokens = Math.min(capacity, b.tokens + ((now - b.at) / 1000) * refillPerSec);
    b.at = now;
    const ok = b.tokens >= 1;
    if (ok) b.tokens -= 1;
    buckets.set(key, b);
    return ok;
  };
}

const allow = createLimiter({ capacity: 5, refillPerSec: 0.5 });
if (!allow(req.ip)) return res.status(429).end();`],

  ['priya_dev', 'Pandas: clean a messy CSV', 'The ten lines I run on every new dataset: trim, types, duplicates, missing values.', 'python', 'data-and-scripts', 600, ['pandas', 'csv', 'cleaning'],
`import pandas as pd

df = pd.read_csv("data.csv")
df.columns = df.columns.str.strip().str.lower().str.replace(" ", "_")
df = df.drop_duplicates()
df["date"] = pd.to_datetime(df["date"], errors="coerce")
df["amount"] = pd.to_numeric(df["amount"], errors="coerce")
df = df.dropna(subset=["date", "amount"])
df["category"] = df["category"].fillna("unknown").str.strip().str.title()
print(df.describe(include="all"))
df.to_csv("clean.csv", index=False)`],
  ['priya_dev', 'Group and summarise with pandas', 'Monthly totals by category with percentage share, ready for a chart.', 'python', 'data-and-scripts', 400, ['pandas', 'analysis'],
`monthly = (
    df.assign(month=df["date"].dt.to_period("M"))
      .groupby(["month", "category"], as_index=False)["amount"].sum()
)
monthly["share"] = (
    monthly["amount"] / monthly.groupby("month")["amount"].transform("sum") * 100
).round(1)
print(monthly.sort_values(["month", "share"], ascending=[True, False]).head(12))`],
  ['priya_dev', 'Go worker pool', 'A bounded worker pool with a results channel and clean shutdown.', 'go', 'algorithms', 1100, ['go', 'concurrency'],
`func process(jobs []int, workers int) []int {
	in := make(chan int)
	out := make(chan int)
	var wg sync.WaitGroup
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for j := range in {
				out <- j * j
			}
		}()
	}
	go func() {
		for _, j := range jobs { in <- j }
		close(in)
		wg.Wait()
		close(out)
	}()
	var results []int
	for r := range out { results = append(results, r) }
	return results
}`],
  ['priya_dev', 'Regex cookbook (email, URL, dates)', 'Tested patterns with comments and the edge cases they do and do not handle.', 'javascript', 'utilities', 0, ['regex', 'validation'],
`const patterns = {
  // good enough for forms; confirm by sending an email
  email: /^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/,
  // http or https, optional port and path
  url: /^https?:\\/\\/[\\w.-]+(:\\d+)?(\\/[^\\s]*)?$/i,
  // 2026-12-31
  isoDate: /^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$/,
  // 3 or 6 digit hex colour
  hex: /^#([0-9a-f]{3}|[0-9a-f]{6})$/i,
};

patterns.email.test('ada@example.com'); // true`],
  ['priya_dev', 'Rust: read a file and count words', 'Idiomatic error handling with the ? operator and a HashMap word counter.', 'rust', 'data-and-scripts', 700, ['rust', 'files'],
`use std::{collections::HashMap, fs};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let text = fs::read_to_string("input.txt")?;
    let mut counts: HashMap<String, usize> = HashMap::new();
    for word in text.split_whitespace() {
        let w = word.trim_matches(|c: char| !c.is_alphanumeric()).to_lowercase();
        if !w.is_empty() {
            *counts.entry(w).or_insert(0) += 1;
        }
    }
    let mut top: Vec<_> = counts.into_iter().collect();
    top.sort_by(|a, b| b.1.cmp(&a.1));
    for (w, n) in top.iter().take(10) { println!("{n:>4}  {w}"); }
    Ok(())
}`],
  ['maya_codes', 'Playwright login test template', 'A reusable login fixture and a smoke test that checks the dashboard loads.', 'typescript', 'testing', 900, ['playwright', 'e2e', 'testing'],
`import { test as base, expect } from '@playwright/test';

const test = base.extend<{ loggedIn: void }>({
  loggedIn: async ({ page }, use) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('demo@example.com');
    await page.getByLabel('Password').fill('Password123');
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page).toHaveURL(/dashboard/);
    await use();
  },
});

test('dashboard shows the greeting', async ({ page, loggedIn }) => {
  await expect(page.getByRole('heading', { name: /welcome/i })).toBeVisible();
});`],
];

function seed(db) {
  const hash = bcrypt.hashSync(PASSWORD, 10);
  const day = (n) => `datetime('now', '-${n} days', '-${(n * 37) % 600} minutes')`;
  let rnd = 20260101; // small deterministic generator so the demo data is the same every time
  const rand = (n) => { rnd = (rnd * 1103515245 + 12345) & 0x7fffffff; return rnd % n; };

  transaction(db, () => {
    const uid = {};
    for (const [username, email, role] of USERS) {
      uid[username] = Number(db.prepare('INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)').run(username, email, hash, role).lastInsertRowid);
    }
    const cat = Object.fromEntries(db.prepare('SELECT slug, id FROM categories').all().map((c) => [c.slug, c.id]));

    const products = [];
    PRODUCTS.forEach(([seller, title, description, language, category, price, tags, code], i) => {
      const age = 40 - Math.floor((i * 40) / PRODUCTS.length); // spread over the last ~40 days
      const info = db.prepare(
        `INSERT INTO products (seller_id, category_id, title, description, language, price_cents, code, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'published', ${day(age)}, ${day(age)})`
      ).run(uid[seller], cat[category], title, description, language, price, code);
      const id = Number(info.lastInsertRowid);
      setTags(db, id, tags);
      products.push({ id, seller, price, title, seen: {} });
    });

    const COMMENTS = {
      5: ['Exactly what I needed, saved me an hour.', 'Clean, readable and it just worked.', 'Great value. Well commented.', 'Dropped it straight into my project.',
        'Handled the edge cases I had forgotten about.', 'Easy to follow, and the tests I wrote around it passed first time.', 'Better than the library I was about to install.'],
      4: ['Solid. Would like a couple more examples.', 'Good code, small tweak needed for my setup.', 'Works well, nicely explained.',
        'Does what it says. The naming could be clearer.', 'Very usable, I changed the defaults slightly.', 'Good starting point for our codebase.'],
      3: ['Does the job, nothing special.', 'Fine, but I expected a bit more for the price.', 'Works, though I had to rewrite part of it.', 'Okay for a quick fix.'],
    };
    let ref = 1000;
    const buy = (buyer, p, daysAgo, rating) => {
      const o = db.prepare(`INSERT INTO orders (user_id, total_cents, status, payment_ref, created_at) VALUES (?, ?, 'paid', ?, ${day(daysAgo)})`)
        .run(uid[buyer], p.price, p.price ? `MOCK-SEED${ref++}` : 'FREE');
      db.prepare('INSERT INTO order_items (order_id, product_id, seller_id, title_snapshot, price_cents) VALUES (?, ?, ?, ?, ?)')
        .run(o.lastInsertRowid, p.id, uid[p.seller], p.title, p.price);
      db.prepare('UPDATE products SET sales_count = sales_count + 1 WHERE id = ?').run(p.id);
      if ((p.id + daysAgo) % 4) db.prepare('UPDATE products SET downloads = downloads + 1 WHERE id = ?').run(p.id); // most buyers download it
      if (rating) {
        const list = COMMENTS[rating];
        db.prepare(`INSERT INTO reviews (product_id, user_id, rating, comment, created_at, updated_at) VALUES (?, ?, ?, ?, ${day(Math.max(0, daysAgo - 1))}, ${day(Math.max(0, daysAgo - 1))})`)
          .run(p.id, uid[buyer], rating, list[(p.id + (p.seen[rating] = (p.seen[rating] || 0) + 1)) % list.length]);
      }
    };

    // Sales history: every reviewer buys a handful of products over the last month.
    for (const buyer of REVIEWERS) {
      const picks = new Set();
      while (picks.size < 9) picks.add(rand(products.length));
      for (const idx of picks) {
        const p = products[idx];
        const rating = [5, 5, 5, 4, 4, 3][rand(6)];
        buy(buyer, p, 1 + rand(28), rand(10) < 7 ? rating : 0);
      }
    }
    // The demo buyer owns two snippets (one reviewed, one not) so the library and review form both have something to show.
    buy('buyer', products[1], 6, 5);
    buy('buyer', products[2], 3, 0);
    db.prepare('INSERT INTO cart_items (user_id, product_id) VALUES (?, ?)').run(uid.buyer, products[3].id);

    for (const p of products) recalcRating(db, p.id);
  });
}

if (require.main === module) {
  const config = require('./config');
  const { createDb } = require('./db');
  const db = createDb(config.dbFile);
  if (db.prepare('SELECT COUNT(*) n FROM users').get().n > 0) {
    console.log('Database already has data. Delete the database file first to reseed.');
  } else {
    seed(db);
    console.log(`Seeded ${PRODUCTS.length} products and ${USERS.length} users. Password for all: ${PASSWORD}`);
  }
}

module.exports = { seed, PASSWORD };
