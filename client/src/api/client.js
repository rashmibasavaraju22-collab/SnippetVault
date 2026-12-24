const BASE = '/api/v1';
let token = localStorage.getItem('sv_token');
let onUnauthorized = () => {};

export const setToken = (t) => {
  token = t;
  if (t) localStorage.setItem('sv_token', t);
  else localStorage.removeItem('sv_token');
};
export const getToken = () => token;
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details || [];
  }
  // Field-level messages as { field: message }, for forms.
  get fields() {
    return Object.fromEntries(this.details.filter((d) => d.field).map((d) => [d.field, d.message]));
  }
}

const url = (path, query) => {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null && v !== '') qs.set(k, v);
  const s = qs.toString();
  return `${BASE}${path}${s ? `?${s}` : ''}`;
};

async function send(path, { method = 'GET', body, query, raw } = {}) {
  let res;
  try {
    res = await fetch(url(path, query), {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK', "Can't reach the SnippetVault server. Make sure it is still running (the start script's window must stay open) and that you opened http://localhost:4000.");
  }
  if (res.ok && raw) return res;
  if (res.status === 204) return null;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    const e = json.error || {};
    throw new ApiError(res.status, e.code || 'ERROR', e.message || `Request failed (${res.status})`, e.details);
  }
  return json;
}

const get = (path, query) => send(path, { query });
const post = (path, body) => send(path, { method: 'POST', body });
const put = (path, body) => send(path, { method: 'PUT', body });
const patch = (path, body) => send(path, { method: 'PATCH', body });
const destroy = (path) => send(path, { method: 'DELETE' });

export const api = {
  register: (b) => post('/auth/register', b),
  login: (b) => post('/auth/login', b),
  me: () => get('/auth/me'),
  updateMe: (b) => patch('/auth/me', b),
  categories: () => get('/categories'),
  products: (q) => get('/products', q),
  product: (id) => get(`/products/${id}`),
  code: (id) => get(`/products/${id}/code`),
  createProduct: (b) => post('/products', b),
  updateProduct: (id, b) => put(`/products/${id}`, b),
  deleteProduct: (id) => destroy(`/products/${id}`),
  reviews: (id, q) => get(`/products/${id}/reviews`, q),
  addReview: (id, b) => post(`/products/${id}/reviews`, b),
  updateReview: (id, b) => put(`/reviews/${id}`, b),
  deleteReview: (id) => destroy(`/reviews/${id}`),
  sellerProducts: (q) => get('/seller/products', q),
  sellerStats: () => get('/seller/stats'),
  cart: () => get('/cart'),
  addToCart: (productId) => post('/cart/items', { productId }),
  removeFromCart: (productId) => destroy(`/cart/items/${productId}`),
  clearCart: () => destroy('/cart'),
  checkout: (payment) => post('/checkout', payment ? { payment } : {}),
  orders: (q) => get('/orders', q),
  order: (id) => get(`/orders/${id}`),
  library: (q) => get('/me/library', q),
  adminStats: () => get('/admin/stats'),
  adminUsers: (q) => get('/admin/users', q),
  adminUpdateUser: (id, b) => patch(`/admin/users/${id}`, b),
  adminProducts: (q) => get('/admin/products', q),
  adminUpdateProduct: (id, b) => patch(`/admin/products/${id}`, b),
  // Authenticated file download: fetch as a blob, then save it.
  async download(id) {
    const res = await send(`/products/${id}/download`, { raw: true });
    const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || 'snippet.txt';
    const objectUrl = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: objectUrl, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objectUrl);
  },
};
