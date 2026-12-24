const fs = require('fs');
const path = require('path');
const express = require('express');
const config = require('./config');
const { createDb } = require('./db');
const { createApp } = require('./app');
const { seed } = require('./seed');

const db = createDb(config.dbFile);
if (process.env.SEED !== '0' && db.prepare('SELECT COUNT(*) n FROM users').get().n === 0) {
  seed(db);
  console.log('Empty database: loaded demo data (see README for the demo logins).');
}

const app = createApp(db, { jwtSecret: config.loadSecret(), rateLimit: process.env.RATE_LIMIT !== '0', logger: process.env.NODE_ENV !== 'test' });

// Serve the built React app from the same port, with a fallback for client-side routes.
if (fs.existsSync(path.join(config.clientDist, 'index.html'))) {
  app.use(express.static(config.clientDist));
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
}

const server = app.listen(config.port, () => {
  console.log(`SnippetVault running at http://localhost:${config.port}  (API docs: /api/docs)`);
});
const shutdown = () => server.close(() => { db.close(); process.exit(0); });
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
