const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const { createDb } = require('./db');
const { createApp } = require('./app');

// Use JWT_SECRET if set; otherwise create a random one once and keep it next to the database,
// so logins survive restarts without anyone having to configure anything.
function loadSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const file = path.join(__dirname, '..', '.jwt-secret');
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim();
  const secret = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

const app = createApp(createDb(), { jwtSecret: loadSecret() });
const dist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(dist)) { // serve the built React app
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}
const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`SnippetVault running on http://localhost:${port}`));
