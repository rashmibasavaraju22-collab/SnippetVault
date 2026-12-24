# SnippetVault

A marketplace where developers buy and sell code snippets. Built on the **NERD** stack: **N**ode.js, **E**xpress, **R**eact, **S**QLite (the D is for database).

The centrepiece is a documented, tested **Express REST API** (`/api/v1`, 25 paths). The React storefront is a client that shows it working: browse, buy, review, sell, and administer.

## Run it (one step)

Needs **Node.js 22.5 or newer** (`.nvmrc` pins 22). Node prints "SQLite is an experimental feature" at startup because the built-in `node:sqlite` module is still marked experimental; that warning is expected and harmless.

- Windows: double-click `start.bat`
- macOS / Linux: `./start.sh`

First run installs packages, builds the client, seeds demo data and opens <http://localhost:4000>. Close the window (or Ctrl+C) to stop.

## Demo logins

Password for all: `Password123`

| Role | Email |
|---|---|
| Buyer (owns 2 snippets, 1 in cart) | `buyer@snippetvault.test` |
| Seller (8 listings, sales history) | `seller@snippetvault.test` |
| Admin | `admin@snippetvault.test` |

Checkout is simulated. Use card `4242 4242 4242 4242` with any future expiry. `4000 0000 0000 0002` is declined, to show the failure path. No real money moves.

## API

- Interactive docs (Swagger UI): <http://localhost:4000/api/docs>
- OpenAPI JSON: `/api/openapi.json`
- Postman collection: `docs/snippetvault.postman_collection.json` (set the `token` variable from `POST /auth/login`)

| Area | Endpoints |
|---|---|
| Auth | register, login, me, update profile |
| Catalogue | list/search/filter/sort/paginate products, categories, product detail, reviews |
| Selling | create, update, delete products, seller products, seller stats |
| Cart and checkout | cart CRUD, `POST /checkout` (one transaction), orders |
| Library | purchased snippets, full code, download |
| Reviews | one per buyer, rating average recalculated |
| Admin | platform stats, users (suspend, role), products (remove, restore) |

Responses: `{data}`, lists `{data, meta:{page,limit,total,pages}}`, errors `{error:{code,message,details?}}`.

Key rules: the public sees only a preview (first 8 lines); full code needs a purchase; you can't buy your own snippet or buy twice; totals are computed on the server in integer cents; order items snapshot title and price; checkout is atomic; the last admin can't be demoted or suspended.

## Develop

```bash
cd server && npm install && npm test      # 49 API tests (browser tests: see "Tests and CI")
npm run seed                              # (re)seed an empty database
cd ../client && npm install && npm run dev   # http://localhost:5173, proxies /api to :4000
```

Config (environment variables): `PORT` (4000), `DB_FILE`, `JWT_SECRET` (generated into `server/.jwt-secret` if unset), `CORS_ORIGINS`, `SEED=0` to skip auto-seeding.

## Stack notes

Express 5, built-in `node:sqlite` (no native build step), zod validation, JWT + bcrypt, helmet, cors, express-rate-limit, compression, morgan, swagger-ui-express; React 19 + Vite + react-router. Tests use `node:test` and supertest.

See `PLAN.md` for the full design.

## Tests and CI

| Layer | Where | Run it | What it checks |
|---|---|---|---|
| API | `server/test` | `cd server && npm test` | 49 tests: every endpoint, the business rules BR1 to BR15, error shapes |
| Browser | `e2e/tests` | `cd e2e && npm install && npx playwright install chromium && npm test` | 41 tests: the user journeys for visitor, buyer, seller and admin; an axe accessibility scan of every page in both themes; keyboard and zoom checks; a stored-XSS attack; security headers |

The browser tests need the client built first (`cd client && npm run build`). They start their own server on port 4300 with a fresh seeded database, so they never touch your data.

GitHub Actions runs both layers, the lint and a dependency audit on every push and pull request (`.github/workflows/ci.yml`).
