import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { useAsync, useDebounced, useTitle } from '../hooks';
import { dateOnly, money, moneyPlain } from '../utils';
import { BarChart, ErrorBox, Loading, Pagination } from '../components/ui';

function Overview() {
  const { data, error, loading, reload } = useAsync(() => api.adminStats(), []);
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const s = data.data;
  return (
    <>
      <div className="stat-grid">
        <div className="card stat"><span className="muted small">Revenue</span><strong>{moneyPlain(s.revenueCents)}</strong></div>
        <div className="card stat"><span className="muted small">Orders</span><strong>{s.orders}</strong></div>
        <div className="card stat"><span className="muted small">Users</span><strong>{s.users}</strong></div>
        <div className="card stat"><span className="muted small">Live listings</span><strong>{s.products}</strong></div>
      </div>
      <div className="card pad-card">
        <h3>Revenue, last 30 days</h3>
        <BarChart data={s.last30Days} valueKey="revenueCents" label="Revenue per day" format={moneyPlain} />
        <h4>Top sellers</h4>
        <ol>{s.topSellers.map((t) => <li key={t.id}>{t.username} <span className="muted">· {t.sales} sales · {moneyPlain(t.earningsCents)}</span></li>)}</ol>
      </div>
    </>
  );
}

function Users() {
  const toast = useToast();
  const { user: me } = useAuth();
  const [q, setQ] = useState('');
  const dq = useDebounced(q, 300);
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useAsync(() => api.adminUsers({ q: dq, page, limit: 10 }), [dq, page]);
  const change = async (u, patch, msg) => {
    try { await api.adminUpdateUser(u.id, patch); toast(msg); reload(); } catch (e) { toast(e.message, 'error'); }
  };
  return (
    <>
      <input type="search" className="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search username or email" aria-label="Search users" />
      <ErrorBox error={error} retry={reload} />
      {loading && !data ? <Loading /> : data && (
        <div className="table-wrap card">
          <table>
            <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Joined</th><th /></tr></thead>
            <tbody>
              {data.data.map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.username}</strong><div className="muted small">{u.email}</div></td>
                  <td>{u.role}</td>
                  <td><span className={`badge-pill ${u.status === 'active' ? 'ok' : 'bad'}`}>{u.status}</span></td>
                  <td>{dateOnly(u.createdAt)}</td>
                  <td className="actions">
                    {u.id !== me.id && <button className="btn sm" onClick={() => change(u, { status: u.status === 'active' ? 'suspended' : 'active' }, u.status === 'active' ? 'User suspended' : 'User reactivated')}>{u.status === 'active' ? 'Suspend' : 'Reactivate'}</button>}
                    <button className="btn sm" onClick={() => change(u, { role: u.role === 'admin' ? 'user' : 'admin' }, 'Role updated')}>{u.role === 'admin' ? 'Remove admin' : 'Make admin'}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination meta={data?.meta} onPage={setPage} />
    </>
  );
}

function Products() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const dq = useDebounced(q, 300);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useAsync(() => api.adminProducts({ q: dq, status, page, limit: 10 }), [dq, status, page]);
  const set = async (p, s) => {
    try { await api.adminUpdateProduct(p.id, { status: s }); toast(s === 'removed' ? 'Listing removed' : 'Listing restored'); reload(); } catch (e) { toast(e.message, 'error'); }
  };
  return (
    <>
      <div className="row gap">
        <input type="search" className="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search listings" aria-label="Search listings" />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Status">
          <option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option><option value="removed">Removed</option>
        </select>
      </div>
      <ErrorBox error={error} retry={reload} />
      {loading && !data ? <Loading /> : data && (
        <div className="table-wrap card">
          <table>
            <thead><tr><th>Title</th><th>Seller</th><th>Status</th><th>Price</th><th>Sold</th><th /></tr></thead>
            <tbody>
              {data.data.map((p) => (
                <tr key={p.id}>
                  <td><Link to={`/product/${p.id}`}>{p.title}</Link></td>
                  <td>{p.seller.username}</td>
                  <td><span className={`badge-pill ${p.status === 'published' ? 'ok' : p.status === 'draft' ? 'warn' : 'bad'}`}>{p.status}</span></td>
                  <td>{money(p.priceCents)}</td>
                  <td>{p.salesCount}</td>
                  <td className="actions">
                    {p.status === 'removed'
                      ? <button className="btn sm" onClick={() => set(p, 'published')}>Restore</button>
                      : <button className="btn sm danger" onClick={() => set(p, 'removed')}>Remove</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination meta={data?.meta} onPage={setPage} />
    </>
  );
}

export default function Admin() {
  useTitle('Admin');
  const [tab, setTab] = useState('overview');
  return (
    <div>
      <h1>Admin</h1>
      <div className="tabs" role="tablist">
        {[['overview', 'Overview'], ['users', 'Users'], ['products', 'Listings']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'overview' && <Overview />}
      {tab === 'users' && <Users />}
      {tab === 'products' && <Products />}
    </div>
  );
}
