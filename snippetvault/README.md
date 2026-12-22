# SnippetVault: Developer Code & API Snippet Manager

Stack (NERD): **N**ode.js, **E**xpress.js, **R**eact, SQLite (Node's built-in `node:sqlite`, so nothing native to compile).

Requires Node.js 22.5 or newer.

## Features
- Register and log in (bcrypt-hashed passwords, JWT sessions)
- Save code snippets and API requests (method, URL, headers, body)
- Tags, favorites, full-text search, filters by language, tag and type
- Syntax highlighting, copy code, copy an API request as cURL
- Each user only sees their own snippets

## Quick start (one script)
Windows: double-click `start.bat`. macOS/Linux: `./start.sh`. The first run installs and builds; it then opens http://localhost:4000. Needs Node.js 22.5+.

## Run it (manual, for development)
```bash
cd server && npm install && npm start        # API on :4000
cd client && npm install && npm run dev      # UI on :5173 (proxies /api)
```
Production: `cd client && npm run build`, then `npm start` in `server` serves the UI and API on :4000.
Set `JWT_SECRET` in the environment for any real deployment.

## Tests
`cd server && npm test`

## API
| Method | Path | Purpose |
|---|---|---|
| POST | /api/auth/register, /api/auth/login | get a token |
| GET | /api/snippets?q=&language=&tag=&type=&favorite= | list and search |
| POST | /api/snippets | create |
| GET/PUT/DELETE | /api/snippets/:id | read, update, delete |
| PATCH | /api/snippets/:id/favorite | toggle favorite |
| GET | /api/tags, /api/stats | sidebar data |

Tables: `users`, `snippets`, `tags`, `snippet_tags` (many-to-many).
