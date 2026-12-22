let token = localStorage.getItem('sv_token');

export const setToken = (t) => {
  token = t;
  t ? localStorage.setItem('sv_token', t) : localStorage.removeItem('sv_token');
};
export const hasToken = () => !!token;

async function request(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  register: (u, p) => request('/auth/register', { method: 'POST', body: { username: u, password: p } }),
  login: (u, p) => request('/auth/login', { method: 'POST', body: { username: u, password: p } }),
  me: () => request('/auth/me'),
  list: (params) => request(`/snippets?${new URLSearchParams(params)}`),
  create: (s) => request('/snippets', { method: 'POST', body: s }),
  update: (id, s) => request(`/snippets/${id}`, { method: 'PUT', body: s }),
  favorite: (id) => request(`/snippets/${id}/favorite`, { method: 'PATCH' }),
  remove: (id) => request(`/snippets/${id}`, { method: 'DELETE' }),
  tags: () => request('/tags'),
  stats: () => request('/stats'),
};
