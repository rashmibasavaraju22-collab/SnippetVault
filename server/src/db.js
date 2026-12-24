const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite'); // built into Node 22.5+, no native build step

const CATEGORIES = [
  'Web Frontend', 'Backend and APIs', 'Databases and SQL', 'DevOps and Shell',
  'Algorithms', 'Data and Scripts', 'Testing', 'Utilities',
];
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function createDb(file = ':memory:') {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  const ins = db.prepare('INSERT OR IGNORE INTO categories (name, slug) VALUES (?, ?)');
  for (const c of CATEGORIES) ins.run(c, slugify(c));
  return db;
}

// Runs fn inside one transaction: commits if it returns, rolls back if it throws (BR6).
function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

module.exports = { createDb, transaction, slugify, CATEGORIES };
