const test = require('node:test');
const assert = require('node:assert');
const { makeApp, register, request, makeAdmin } = require('./helpers');

test('register, login and /me', async () => {
  const { app } = makeApp();
  const ok = await request(app).post('/api/v1/auth/register').send({ username: 'ada_dev', email: 'Ada@Example.com', password: 'Password123' });
  assert.strictEqual(ok.status, 201);
  assert.strictEqual(ok.body.data.user.email, 'ada@example.com'); // lower-cased
  assert.ok(ok.body.data.token);
  assert.strictEqual(ok.body.data.user.password_hash, undefined);

  const dupEmail = await request(app).post('/api/v1/auth/register').send({ username: 'other', email: 'ada@example.com', password: 'Password123' });
  assert.strictEqual(dupEmail.status, 409);
  const dupName = await request(app).post('/api/v1/auth/register').send({ username: 'ADA_DEV', email: 'x@example.com', password: 'Password123' });
  assert.strictEqual(dupName.status, 409);

  const weak = await request(app).post('/api/v1/auth/register').send({ username: 'bob', email: 'bob@example.com', password: 'short' });
  assert.strictEqual(weak.status, 422);
  assert.strictEqual(weak.body.error.code, 'VALIDATION_ERROR');
  assert.strictEqual(weak.body.error.details[0].field, 'password');
  const badName = await request(app).post('/api/v1/auth/register').send({ username: 'a b', email: 'bob@example.com', password: 'Password123' });
  assert.strictEqual(badName.status, 422);

  const login = await request(app).post('/api/v1/auth/login').send({ email: 'ada@example.com', password: 'Password123' });
  assert.strictEqual(login.status, 200);
  const me = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${login.body.data.token}`);
  assert.strictEqual(me.status, 200);
  assert.strictEqual(me.body.data.user.username, 'ada_dev');
  assert.strictEqual(me.body.data.user.purchases, 0);
});

test('login errors are generic, and protected routes need a valid token', async () => {
  const { app } = makeApp();
  await register(app, 'carol');
  const wrongPw = await request(app).post('/api/v1/auth/login').send({ email: 'carol@test.dev', password: 'nope-nope-nope' });
  const noUser = await request(app).post('/api/v1/auth/login').send({ email: 'ghost@test.dev', password: 'Password123' });
  assert.strictEqual(wrongPw.status, 401);
  assert.strictEqual(noUser.status, 401);
  assert.strictEqual(wrongPw.body.error.message, noUser.body.error.message);

  assert.strictEqual((await request(app).get('/api/v1/auth/me')).status, 401);
  assert.strictEqual((await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer garbage')).status, 401);
  assert.strictEqual((await request(app).get('/api/v1/cart')).status, 401);
});

test('suspended users cannot log in and are cut off immediately', async () => {
  const { app, db } = makeApp();
  const u = await register(app, 'dave');
  db.prepare("UPDATE users SET status = 'suspended' WHERE id = ?").run(u.user.id);
  assert.strictEqual((await u.get('/auth/me')).status, 403);
  const login = await request(app).post('/api/v1/auth/login').send({ email: 'dave@test.dev', password: 'Password123' });
  assert.strictEqual(login.status, 403);
});

test('profile updates need the current password for email and password changes', async () => {
  const { app } = makeApp();
  const u = await register(app, 'erin');
  await register(app, 'frank');
  assert.strictEqual((await u.patch('/auth/me').send({ password: 'NewPassword9' })).status, 422);
  assert.strictEqual((await u.patch('/auth/me').send({ username: 'frank' })).status, 409);
  const ok = await u.patch('/auth/me').send({ password: 'NewPassword9', currentPassword: 'Password123' });
  assert.strictEqual(ok.status, 200);
  const login = await request(app).post('/api/v1/auth/login').send({ email: 'erin@test.dev', password: 'NewPassword9' });
  assert.strictEqual(login.status, 200);
  assert.ok(ok.body.data.token, 'a fresh token comes back when the password changes');
  const fresh = (url) => request(app).get(`/api/v1${url}`).set('Authorization', `Bearer ${ok.body.data.token}`);
  assert.strictEqual((await fresh('/auth/me')).status, 200);
  assert.strictEqual((await u.patch('/auth/me').send({})).status, 401); // the old token is dead now
});

test('a password change ends every older session, an email change does not', async () => {
  const { app } = makeApp();
  const u = await register(app, 'hana');
  const second = (await request(app).post('/api/v1/auth/login').send({ email: 'hana@test.dev', password: 'Password123' })).body.data.token;
  const asSecond = () => request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${second}`);
  assert.strictEqual((await asSecond()).status, 200);
  assert.strictEqual((await u.patch('/auth/me').send({ username: 'hana2' })).status, 200);
  assert.strictEqual((await asSecond()).status, 200, 'changing the username keeps other sessions');
  await u.patch('/auth/me').send({ password: 'BrandNewPass1', currentPassword: 'Password123' });
  const after = await asSecond();
  assert.strictEqual(after.status, 401);
  assert.match(after.body.error.message, /log in again/i);
  const old = await request(app).post('/api/v1/auth/login').send({ email: 'hana@test.dev', password: 'Password123' });
  assert.strictEqual(old.status, 401);
});

test('a token without the password fingerprint (an old-style token) is refused', async () => {
  const { app } = makeApp();
  const secret = 'test-secret'; // the default secret createApp uses in tests
  const u = await register(app, 'ivan');
  const jwt = require('jsonwebtoken');
  const legacy = jwt.sign({ sub: u.user.id, role: 'user' }, secret, { expiresIn: '7d' });
  const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${legacy}`);
  assert.strictEqual(res.status, 401);
});

test('login is rate limited', async () => {
  const { app } = makeApp({ rateLimit: true, loginLimit: 3 });
  await register(app, 'gina');
  const codes = [];
  for (let i = 0; i < 5; i++) {
    codes.push((await request(app).post('/api/v1/auth/login').send({ email: 'gina@test.dev', password: 'wrong-password' })).status);
  }
  assert.deepStrictEqual(codes, [401, 401, 401, 429, 429]);
  const limited = await request(app).post('/api/v1/auth/login').send({ email: 'gina@test.dev', password: 'wrong-password' });
  assert.strictEqual(limited.body.error.code, 'RATE_LIMITED');
});

test('admin routes need the admin role', async () => {
  const { app, db } = makeApp();
  const u = await register(app, 'hank');
  assert.strictEqual((await u.get('/admin/stats')).status, 403);
  makeAdmin(db, u.user.id);
  assert.strictEqual((await u.get('/admin/stats')).status, 200);
});
