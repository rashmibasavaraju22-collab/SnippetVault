const { defineConfig } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const PORT = 4300;
const root = path.join(__dirname, '..');
const tmp = path.join(__dirname, '.tmp');
const dbFile = path.join(tmp, 'e2e.db');

// Every run starts from a fresh, seeded database.
fs.mkdirSync(tmp, { recursive: true });
for (const f of [dbFile, `${dbFile}-wal`, `${dbFile}-shm`]) fs.rmSync(f, { force: true });

if (!fs.existsSync(path.join(root, 'client', 'dist', 'index.html'))) {
  throw new Error('client/dist is missing. Run "npm run build" in client/ first.');
}

module.exports = defineConfig({
  testDir: './tests',
  workers: 1, // the tests share one database and some depend on the state earlier ones leave
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'off', colorScheme: 'dark' },
  webServer: {
    command: 'node server/src/index.js',
    cwd: root,
    url: `http://localhost:${PORT}/api/v1/health`,
    reuseExistingServer: false,
    timeout: 30_000,
    env: { PORT: String(PORT), DB_FILE: dbFile, JWT_SECRET: 'e2e-only-secret', RATE_LIMIT: '0', NODE_ENV: 'test' },
  },
});
