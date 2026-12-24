# SnippetVault v2: complete build plan

Status: PLAN ONLY. Nothing below is built yet.

**One line:** SnippetVault is an online marketplace where developers buy and sell code snippets, templates and small utilities.

**Assignment fit.** Open-ended experiment: "illustrate APIs for web applications in one of the given domains using Express and Node packages". Domain chosen: **E-Commerce**. Stack (submitted to the teacher): **NERD = Node.js, Express.js, React, SQLite**. Title submitted: **SnippetVault** (the old subtitle is dropped).

**What gets marked, so what we optimise for:** (1) a well-designed REST API in Express, (2) sensible use of Node packages, (3) a working demo with a front end, (4) a clear report. The React storefront exists to show the API working.

---

## 0. Decisions I am assuming (change any before I start)

| # | Decision | Default |
| --- | --- | --- |
| D1 | Roles | One `user` role that can both buy and sell, plus `admin`. |
| D2 | What is sold | Text code only (stored in the database). No file uploads. |
| D3 | Payment | Mocked. Fake card form. Card number `4000 0000 0000 0002` simulates a decline, everything else succeeds. Nothing card-related is stored. |
| D4 | Currency | USD, stored as integer cents, shown as `$12.50`. Price range 0 (free) to $500. Free snippets are allowed and skip the card step. |
| D5 | Login | Email + password, with a unique display username. |
| D6 | Project location | Same GitHub repo (`destic-shadow/snippetvault`), old code replaced on `main` in new commits. Old report and guide removed. |
| D7 | Look | Clean, fast, modern store UI. Dark and light mode. No heavy textures. Single accent colour. Responsive down to phone width. |
| D8 | Demo data | Seed script with 3 demo accounts and about 25 snippets, runs only on an empty database. |

---

## 1. Users, roles and permissions

| Role | Can do |
| --- | --- |
| Visitor (no login) | Browse, search, filter, view product pages with **preview only**, read reviews. |
| User | Everything a visitor can, plus: cart, checkout, orders, "My library" (full code of owned snippets), reviews, create and manage own listings, seller dashboard, edit own profile. |
| Admin | Everything a user can, plus: remove any listing, suspend or promote users, platform stats. |

Permission matrix (Y = allowed, O = only own, P = only if purchased):

| Action | Visitor | User | Admin |
| --- | --- | --- | --- |
| List and view products (preview) | Y | Y | Y |
| See full code | no | O or P | Y |
| Create product | no | Y | Y |
| Edit or delete product | no | O | Y |
| Cart, checkout, orders | no | Y (own) | Y (own) |
| Write review | no | P | P |
| Edit or delete review | no | O | Y (delete) |
| Admin endpoints | no | no | Y |

---

## 2. Business rules (numbered so tests and the report can refer to them)

- **BR1** Public responses never include full `code`; they include `preview` (first 8 lines, max 600 characters).
- **BR2** Full code is returned only to the seller, an admin, or a user who has a paid order item for that product.
- **BR3** A user cannot add their own product to the cart or buy it.
- **BR4** A user cannot buy the same product twice. Adding an already-owned product to the cart returns 409.
- **BR5** Only products with `status = 'published'` can be added to a cart or bought. If a cart item stops being buyable, checkout fails with 409 and lists the offending items.
- **BR6** Checkout is **one SQLite transaction**: create order, create order items, increment seller stats via order items, clear cart. If anything fails nothing is written.
- **BR7** Money is integer cents everywhere. Totals are computed on the server from current prices, never trusted from the client.
- **BR8** `order_items` store `title_snapshot` and `price_cents` at purchase time.
- **BR9** Only a buyer of a product can review it. One review per user per product, rating 1 to 5. Editing is allowed.
- **BR10** `rating_avg` and `rating_count` on a product are recalculated whenever a review is created, edited or deleted.
- **BR11** Deleting a product that has orders **soft-deletes** it (`status = 'removed'`) so order history and buyers' library still work. A product with no orders is hard-deleted.
- **BR12** A seller sees only their own listings in the seller area. Sales figures count only paid order items.
- **BR13** Suspended users cannot log in (403) and their listings are hidden from the catalogue.
- **BR14** The last admin cannot be demoted or suspended.
- **BR15** `downloads` on a product increments each time its code file is downloaded by an entitled user.

---

## 3. Database design (SQLite via built-in `node:sqlite`)

PRAGMAs: `journal_mode=WAL`, `foreign_keys=ON`. Timestamps are ISO-8601 text (`datetime('now')`).

**users**
| Column | Type | Notes |
| --- | --- | --- |
| id | INTEGER PK AUTOINCREMENT | |
| username | TEXT NOT NULL UNIQUE | 3 to 30 chars, letters/digits/`_`/`-` |
| email | TEXT NOT NULL UNIQUE | stored lower-case |
| password_hash | TEXT NOT NULL | bcrypt cost 10 |
| role | TEXT NOT NULL DEFAULT 'user' | CHECK in ('user','admin') |
| status | TEXT NOT NULL DEFAULT 'active' | CHECK in ('active','suspended') |
| created_at | TEXT NOT NULL | |

**categories**: id, name UNIQUE, slug UNIQUE. Seeded: Web Frontend, Backend and APIs, Databases and SQL, DevOps and Shell, Algorithms, Data and Scripts, Testing, Utilities.

**products**
| Column | Type | Notes |
| --- | --- | --- |
| id | INTEGER PK | |
| seller_id | INTEGER NOT NULL | FK users, ON DELETE CASCADE |
| category_id | INTEGER NOT NULL | FK categories |
| title | TEXT NOT NULL | 3 to 120 chars |
| description | TEXT NOT NULL | 10 to 2000 chars |
| language | TEXT NOT NULL | one of the supported list |
| price_cents | INTEGER NOT NULL | CHECK 0 to 50000 |
| code | TEXT NOT NULL | 1 to 50000 chars, never sent publicly |
| status | TEXT NOT NULL DEFAULT 'published' | CHECK in ('draft','published','removed') |
| downloads | INTEGER NOT NULL DEFAULT 0 | |
| sales_count | INTEGER NOT NULL DEFAULT 0 | updated at checkout |
| rating_avg | REAL NOT NULL DEFAULT 0 | |
| rating_count | INTEGER NOT NULL DEFAULT 0 | |
| created_at, updated_at | TEXT NOT NULL | |

Indexes: seller_id, category_id, (status, created_at), (status, price_cents), (status, rating_avg).

**tags** (id, name UNIQUE) and **product_tags** (product_id, tag_id, PK pair, cascade). Tags lower-case, max 8 per product, max 24 chars each.

**cart_items**: user_id FK, product_id FK, added_at, PRIMARY KEY (user_id, product_id).

**orders**: id, user_id FK, total_cents INTEGER, status CHECK in ('paid','failed'), payment_ref TEXT (fake, like `MOCK-8F3A..`), created_at. Only paid orders are stored; a declined payment is returned as an error and not stored (keeps history clean).

**order_items**: id, order_id FK cascade, product_id FK, seller_id FK, title_snapshot, price_cents, UNIQUE (order_id, product_id).
Ownership check = exists order_item joined to an order of that user. Add index on (product_id), (seller_id).

**reviews**: id, product_id FK cascade, user_id FK cascade, rating INTEGER CHECK 1 to 5, comment TEXT max 1000, created_at, updated_at, UNIQUE (product_id, user_id).

ER summary: users 1-N products; users 1-N orders; orders 1-N order_items N-1 products; products N-M tags; users 1-N cart_items N-1 products; products 1-N reviews N-1 users; categories 1-N products.

Supported languages (matches highlight.js common set): javascript, typescript, python, java, c, cpp, csharp, go, rust, php, ruby, swift, kotlin, sql, bash, html, css, json, yaml, markdown, text.

---

## 4. API specification (`/api/v1`)

Global conventions:
- JSON in, JSON out. `Authorization: Bearer <jwt>` for protected routes. JWT 7 days, contains `sub` (user id), `role`.
- Success list shape: `{ "data": [...], "meta": { "page": 1, "limit": 12, "total": 57, "pages": 5 } }`.
- Success single shape: `{ "data": { ... } }`.
- Error shape: `{ "error": { "code": "VALIDATION_ERROR", "message": "Human readable", "details": [ { "field": "price", "message": "..." } ] } }`.
- Error codes: `VALIDATION_ERROR` 422, `BAD_REQUEST` 400, `UNAUTHORIZED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT` 409, `PAYMENT_DECLINED` 402, `RATE_LIMITED` 429, `INTERNAL` 500.
- Pagination query: `page` (default 1), `limit` (default 12, max 50).
- Foreign users' private records return **404**, not 403, so existence is not leaked.

### 4.1 Auth
| Method and path | Auth | Body or query | Success | Errors |
| --- | --- | --- | --- | --- |
| POST `/auth/register` | no | username, email, password (min 8) | 201 `{user, token}` | 422, 409 (email or username taken) |
| POST `/auth/login` | no | email, password | 200 `{user, token}` | 401 (generic message), 403 suspended, 429 |
| GET `/auth/me` | yes | | 200 `{user}` incl. counts (purchases, listings) | 401 |
| PATCH `/auth/me` | yes | username?, email?, password? (needs `currentPassword`) | 200 `{user}` | 422, 409, 401 |

### 4.2 Catalogue
| Method and path | Auth | Notes |
| --- | --- | --- |
| GET `/categories` | no | All categories with product counts (published only). |
| GET `/products` | no | Query: `q` (title, description, tags), `category` (slug), `language`, `tag`, `minPrice`, `maxPrice` (cents), `seller` (username), `free=true`, `sort` = `newest` (default) / `price_asc` / `price_desc` / `rating` / `popular`, `page`, `limit`. Published and non-suspended sellers only. Returns card fields: id, title, preview, language, category, price_cents, rating_avg, rating_count, sales_count, seller `{id, username}`, tags. |
| GET `/products/:id` | optional | Full detail with `preview`, description, reviews summary, and `owned: true/false` and `isSeller` flags when logged in. 404 for removed or draft unless seller or admin. |
| GET `/products/:id/code` | yes | Full code JSON `{ code, language }` if entitled (BR2) else 403. |
| GET `/products/:id/download` | yes | Same entitlement; returns `text/plain` with `Content-Disposition: attachment; filename="<slug>.<ext>"`; increments downloads (BR15). |

### 4.3 Selling
| Method and path | Auth | Notes |
| --- | --- | --- |
| POST `/products` | yes | title, description, language, categoryId, priceCents, code, tags[], status ('draft'|'published'). 201. |
| PUT `/products/:id` | owner/admin | Same fields, all optional. Price change does not affect past orders (BR8). |
| DELETE `/products/:id` | owner/admin | BR11 soft/hard delete. 204. |
| GET `/seller/products` | yes | Own listings of all statuses, with sales_count, rating. |
| GET `/seller/stats` | yes | `{ totalSales, totalEarningsCents, listings, avgRating, topProducts[3], last30Days: [{date, salesCount, earningsCents}] }`. |

### 4.4 Cart and checkout
| Method and path | Auth | Notes |
| --- | --- | --- |
| GET `/cart` | yes | Items with current price, `subtotalCents`, `totalCents`, and `issues[]` (unavailable, now owned). |
| POST `/cart/items` | yes | `{ productId }`. 201. Errors: 404, 409 (already in cart, already owned), 403 (own product), 409 (not published). |
| DELETE `/cart/items/:productId` | yes | 204. |
| DELETE `/cart` | yes | 204. Clears the cart. |
| POST `/checkout` | yes | Body: `{ payment: { cardNumber, expiry, cvc, name } }` (skipped if total is 0). Validates BR3 to BR5, runs the mock payment, runs the transaction (BR6). 201 `{ order }`. Errors: 409 with `details` listing problem items, 402 declined, 400 empty cart. |

### 4.5 Orders and library
| Method and path | Auth | Notes |
| --- | --- | --- |
| GET `/orders` | yes | Own orders, newest first, paginated, with item titles. |
| GET `/orders/:id` | yes (owner) | Detail with items and payment_ref. 404 if not yours. |
| GET `/me/library` | yes | Every purchased product (latest snapshot of title, language, and `purchasedAt`), `?q=` filter, paginated. |

### 4.6 Reviews
| Method and path | Auth | Notes |
| --- | --- | --- |
| GET `/products/:id/reviews` | no | Paginated, newest first, with reviewer username. Also `summary: {avg, count, distribution: {1..5}}`. |
| POST `/products/:id/reviews` | yes | `{ rating, comment? }`. 403 if not a buyer, 409 if already reviewed. Updates product rating (BR10). |
| PUT `/reviews/:id` | owner | Edit. |
| DELETE `/reviews/:id` | owner/admin | 204. |

### 4.7 Admin
| Method and path | Auth | Notes |
| --- | --- | --- |
| GET `/admin/stats` | admin | Users, products, orders, revenue, top sellers, sales per day (30 days). |
| GET `/admin/users` | admin | Paginated, `?q=`, `?status=`. |
| PATCH `/admin/users/:id` | admin | `{ role?, status? }`, BR14 enforced. |
| GET `/admin/products` | admin | All statuses, paginated. |
| PATCH `/admin/products/:id` | admin | `{ status }`, for removing or restoring. |

### 4.8 Platform
| Method and path | Notes |
| --- | --- |
| GET `/health` | `{ status: 'ok', uptime, db: 'ok' }` |
| GET `/docs` (served at `/api/docs`) | Swagger UI (try-it-out, with Authorize button for the JWT). |
| GET `/openapi.json` | The OpenAPI 3 document. |

Total about 40 endpoints.

---

## 5. Validation rules (zod schemas, one per endpoint)

- username: 3 to 30, `[A-Za-z0-9_-]`. email: valid format, max 120. password: 8 to 72 chars (bcrypt limit).
- title 3 to 120; description 10 to 2000; code 1 to 50000; tags 0 to 8 items of 1 to 24 chars `[a-z0-9+#.-]`.
- priceCents integer 0 to 50000. language must be in the supported list. categoryId must exist.
- rating integer 1 to 5; comment 0 to 1000.
- Query strings are coerced and range-checked (page >= 1, limit 1 to 50, minPrice <= maxPrice, sort in allowed list). Unknown sort values return 422, not a silent default.
- Mock card: number 12 to 19 digits (Luhn check **not** enforced so test numbers work), expiry `MM/YY` in the future, cvc 3 to 4 digits.

## 6. Security design

- bcrypt hashed passwords, generic login errors, login rate limit (10 per 15 minutes per IP), general API limit (300 per 15 minutes).
- `helmet` headers, CORS allow-list (localhost origins in dev), 1 MB JSON body limit.
- All SQL through prepared statements with bound values. Dynamic ORDER BY chosen from a fixed map, never interpolated from input.
- JWT secret from `JWT_SECRET`, else generated into an untracked file on first run. Suspended users re-checked on every request (so suspension takes effect immediately).
- Passwords never logged. `morgan` logs method, path, status, time only.
- React escapes output; code is rendered through highlight.js, which escapes HTML.
- Documented residual risks: token in `localStorage`, plain HTTP on localhost, mock payment only.

---

## 7. Server architecture and files

```
server/
  package.json
  .env.example
  src/
    index.js              load env, open db, start server, graceful shutdown
    app.js                createApp(db): middleware order + mount routers
    config.js             env parsing and defaults (PORT, JWT_SECRET, DB_FILE, CORS_ORIGINS)
    db.js                 open db, run schema.sql, helpers (tx wrapper)
    schema.sql
    seed.js               demo data (only when empty, or `npm run seed -- --reset`)
    middleware/
      auth.js             optionalAuth, requireAuth, requireAdmin
      validate.js         zod wrapper for body, query, params
      errors.js           AppError class, notFound, errorHandler
      rateLimit.js        limiters
    routes/
      auth.js  products.js  cart.js  checkout.js  orders.js
      reviews.js  seller.js  admin.js  meta.js (health, docs)
    services/
      entitlement.js      canSeeCode(user, product)
      checkout.js         the transaction
      ratings.js          recalcRating(productId)
      serializers.js      product card/detail shapes, preview(), cents formatting
      mockPayment.js
    docs/openapi.js       OpenAPI 3 object
  test/
    helpers.js            makeApp(), registerUser(), seedProduct()
    auth.test.js  catalogue.test.js  selling.test.js  cart.test.js
    checkout.test.js  reviews.test.js  admin.test.js  security.test.js
```

Middleware order in `app.js`: `helmet` → `cors` → `compression` → `morgan` → `express.json` → rate limiter → `/api/docs` → routers → API 404 → `errorHandler` → (production) static client with SPA fallback.

Scripts: `npm start`, `npm run dev` (node --watch), `npm test`, `npm run seed`.
Requires Node 22.5+ (built-in `node:sqlite`), same as now.

## 8. Front end plan (React 19 + Vite + `react-router-dom`)

```
client/src/
  main.jsx  App.jsx  routes.jsx
  api/client.js           fetch wrapper: base URL, JWT header, error normalising, 401 handling
  api/*.js                products, cart, orders, reviews, seller, admin, auth
  context/AuthContext.jsx, CartContext.jsx, ThemeContext.jsx, ToastContext.jsx
  components/             Header, Footer, ProductCard, ProductGrid, FilterPanel, SortSelect,
                          Pagination, Price, Rating, StarInput, CodeBlock, TagChips,
                          EmptyState, Spinner, Skeleton, Modal, ConfirmButton, FormField, Toast
  pages/                  Home, Browse, ProductDetail, Cart, Checkout, OrderSuccess,
                          Orders, OrderDetail, Library, SellList, SellEdit, SellerDashboard,
                          Login, Register, Profile, AdminDashboard, AdminUsers, AdminProducts, NotFound
  styles/                 tokens.css (colours, spacing, radii), base.css, components.css
```

Screens and what is on them:

1. **Home.** Hero with search box, category tiles, "Top rated", "Newest", "Free" rows, short "how it works".
2. **Browse (`/browse`).** Left filter panel (category, language, price range, free only, min rating), top bar with search and sort, grid of cards, pagination. Filters live in the URL query string so links and back button work.
3. **Product detail (`/product/:id`).** Title, seller link, rating, price, buy panel (Add to cart / Buy now / "In your library" / "Your listing"), description, preview code with a fade-out and lock icon, tags, reviews list with distribution bars, review form for buyers.
4. **Cart (`/cart`).** Items with remove, issues banner (unavailable items), total, Checkout button.
5. **Checkout (`/checkout`).** Order summary, mock card form with the test-card hint, inline errors, spinner, success redirect to `/orders/:id` with confetti-free calm confirmation.
6. **Library (`/library`).** Purchased snippets, full code viewer with Copy and Download, search.
7. **Orders (`/orders`, `/orders/:id`).** History and receipts.
8. **Sell (`/sell`, `/sell/new`, `/sell/:id/edit`).** My listings table (status, price, sales, rating), create and edit form with live language auto-detect and preview, publish/unpublish, delete with confirm.
9. **Seller dashboard (merged into `/sell` in the build).** Totals, last-30-days chart (inline SVG, no chart library), top products.
10. **Auth pages, Profile.**
11. **Admin (`/admin`).** Stats, users table (suspend, promote), products table (remove, restore).

UX rules: loading skeletons, empty states with a next action, every error shown in plain words, toasts for cart and copy actions, keyboard-accessible, focus rings, `prefers-reduced-motion` respected, dark and light theme with saved choice, mobile layout (filters collapse into a drawer).

## 9. Testing plan

Run with `node --test` and `supertest` on an in-memory database. Target roughly 70 to 90 assertions. Cases:

- **Auth:** register ok, duplicate email 409, duplicate username 409, weak password 422, login ok, wrong password 401 with same message as unknown email, suspended login 403, `/me` needs token, rate limit returns 429 after the limit.
- **Catalogue:** pagination meta correct, each filter alone, filters combined, each sort order, `q` matches title/description/tag, invalid sort 422, removed and draft hidden, suspended seller's items hidden, no `code` field in any public response (BR1).
- **Selling:** create (valid and invalid), edit own, edit someone else's gets 404, delete with and without orders (BR11), seller stats numbers match fixtures.
- **Cart:** add, duplicate 409, own product 403, unpublished 409, remove, clear, issues flagged.
- **Checkout:** happy path creates order and items and clears cart; totals computed on the server; declined card returns 402 and writes nothing; stale item returns 409 and writes nothing; already-owned 409; free items skip payment; a forced failure mid-transaction rolls everything back (BR6).
- **Entitlement:** `/code` and `/download` 403 for non-buyer, 200 for buyer, seller, admin; downloads counter increments.
- **Reviews:** non-buyer 403, buyer ok, second review 409, edit, delete, rating average and count recalculated, distribution right.
- **Admin:** non-admin 403, suspend user, cannot demote last admin, remove product, stats.
- **Security:** SQL injection strings in `q` and `tag` are harmless, `sort` cannot inject, oversize body 413, malformed JSON 400, unknown route 404 JSON.

Front end: a manual test checklist (every page, both themes, phone width) with screenshots, run in a real browser with Playwright. The report states plainly that there are no automated React component tests.

## 10. Documentation and delivery

- **OpenAPI 3 document** hand-written once in `docs/openapi.js`, served as Swagger UI at `/api/docs`. Includes request and response examples and the bearer security scheme.
- **Postman collection** generated from the OpenAPI file (`docs/snippetvault.postman_collection.json`) so the teacher can import and run requests.
- **README:** what it is, screenshots, one-script start, demo logins, endpoint overview, how to run tests.
- **start.bat / start.sh:** check Node 22.5+, install server and client deps if missing, build client if missing, seed if the database is empty, open `http://localhost:4000`, run the server. Same approach as before, now with seeding.
- **Demo logins (seed):** `admin@snippetvault.test`, `seller@snippetvault.test`, `buyer@snippetvault.test`, password `Password123`.
- **Packaging:** zip with built client, no `node_modules`, no database, no secrets.

## 11. The report (target 11 pages including cover)

1. Cover (placeholders for name, ID, course, teacher, university).
2. Abstract and objectives.
3. Introduction: the problem, why a snippet marketplace, domain fit with E-Commerce.
4. Technology stack and justification of each Node package.
5. Requirements: functional and non-functional, roles and permissions table.
6. System architecture: three-tier diagram, middleware pipeline diagram.
7. Database design: ER diagram and table definitions.
8. API design: conventions, endpoint reference table, request and response examples for 4 key endpoints (register, list products, checkout, review).
9. Business rules and how each is enforced (BR1 to BR15 table).
10. Front end: pages, component structure, screenshots.
11. Security considerations.
12. Testing: results, coverage table, gaps.
13. Deployment and setup.
14. Limitations and future work.
15. Conclusion and references.
All figures are real (counts, versions, test results are measured, not invented). Written plainly, no padding.

## 12. Build order with checkpoints

| Phase | Work | Done when |
| --- | --- | --- |
| 1 | Clean old code out. Schema, config, db helper, error classes, middleware, app skeleton, health route. | `npm test` runs a health test. |
| 2 | Auth routes, roles, rate limit. | Auth tests pass. |
| 3 | Categories, products CRUD, search, filters, sort, pagination, serializers. | Catalogue and selling tests pass. |
| 4 | Cart, checkout transaction, mock payment, orders, library, entitlement, download. | Cart, checkout, entitlement tests pass. |
| 5 | Reviews and ratings recalculation. | Review tests pass. |
| 6 | Seller stats, admin routes. | Admin tests pass. |
| 7 | OpenAPI docs, Swagger UI, Postman export, seed script. | `/api/docs` works, seed fills the DB. |
| 8 | Full server test review, security tests, fixes. | All tests green. |
| 9 | React: tokens, layout, auth, browse, detail. | Browse and detail usable against live API. |
| 10 | React: cart, checkout, orders, library. | A buyer can complete a purchase in the browser. |
| 11 | React: sell, dashboard, admin, reviews. | Full flow works end to end. |
| 12 | Browser test pass in both themes and phone width, fix problems, screenshots. | Checklist complete. |
| 13 | Start scripts, README, clean-unzip test. | Fresh unzip runs with one script. |
| 14 | Report and user guide, zip, push to GitHub. | Files delivered. |

I will send screenshots after each visual phase (9 to 12) so you can see progress.

## 13. Definition of done

- Every endpoint in section 4 exists, matches the shapes above, and appears in the Swagger docs.
- All business rules BR1 to BR15 are enforced and each has at least one test.
- A new user can: register, browse, search and filter, add to cart, check out, open the code in their library, copy and download it, and leave a review. A seller can: list a snippet, see it sell, and see earnings. An admin can remove a listing and suspend a user.
- Tests pass on Node 22 here. The app starts from a fresh unzip with one script.
- Report and guide match what was actually built, with honest limitations.
- Not verified until tested on real Windows: `start.bat`.

## 14. Risks and how they are handled

| Risk | Plan |
| --- | --- |
| Scope too big | Phases ordered so the API is complete and tested before the UI. Admin UI and seller chart are the first things cut. |
| Not accepted as E-Commerce | Marketplace with products, cart, orders and payments is a textbook e-commerce shape. |
| Windows install problems again | No native modules. `node:sqlite` only. |
| "Failed to fetch" confusion | Clear in-app message when the server is unreachable, and the start script keeps the window open with a plain note. |
| Report drifts from the code | Write the report last, from the real code, tests and screenshots. |


## Deviations from this plan (as built)

- The seller dashboard lives on `/sell` together with the listings table, instead of a separate `/seller` page.
- BR15 does not count the seller's own downloads.
- The seed data has 23 products (plus any you create), 11 users, 47 orders and 36 reviews.
