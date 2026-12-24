const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');

// JWT secret: env var if set, otherwise generated once into an untracked file.
function loadSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const file = path.join(root, '.jwt-secret');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(file, 'utf8').trim();
}

module.exports = {
  root,
  port: Number(process.env.PORT) || 4000,
  dbFile: process.env.DB_FILE || path.join(root, 'snippetvault.db'),
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:4000').split(',').map((s) => s.trim()),
  clientDist: path.join(root, '..', 'client', 'dist'),
  loadSecret,
};
