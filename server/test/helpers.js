const request = require('supertest');
const { createDb } = require('../src/db');
const { createApp } = require('../src/app');

function makeApp(opts) {
  const db = createDb(':memory:');
  return { db, app: createApp(db, opts) };
}

let n = 0;
// Registers a user and returns helpers to call the API as them.
async function register(app, name = `user${++n}`) {
  const res = await request(app).post('/api/v1/auth/register')
    .send({ username: name, email: `${name}@test.dev`, password: 'Password123' });
  if (res.status !== 201) throw new Error(`register failed: ${JSON.stringify(res.body)}`);
  const { user, token } = res.body.data;
  const as = (method, url) => request(app)[method](`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  return { user, token, get: (u) => as('get', u), post: (u) => as('post', u), put: (u) => as('put', u), patch: (u) => as('patch', u), del: (u) => as('delete', u) };
}

const makeAdmin = (db, id) => db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(id);

const productBody = (over = {}) => ({
  title: 'Debounce helper', description: 'A tiny debounce function with cancel support.', language: 'javascript',
  categoryId: 1, priceCents: 500, code: 'function debounce(fn, ms) {\n  let t;\n  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };\n}',
  tags: ['js', 'utils'], ...over,
});

async function createProduct(seller, over) {
  const res = await seller.post('/products').send(productBody(over));
  if (res.status !== 201) throw new Error(`createProduct failed: ${JSON.stringify(res.body)}`);
  return res.body.data;
}

const card = { cardNumber: '4242 4242 4242 4242', expiry: '12/40', cvc: '123', name: 'Test Buyer' };

// Buys products as `buyer` through the real cart + checkout endpoints.
async function buy(buyer, ...products) {
  for (const p of products) await buyer.post('/cart/items').send({ productId: p.id });
  return buyer.post('/checkout').send({ payment: card });
}

module.exports = { makeApp, register, makeAdmin, productBody, createProduct, buy, card, request };
