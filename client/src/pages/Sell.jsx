import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useAsync, useTitle } from '../hooks';
import { money, moneyPlain } from '../utils';
import { BarChart, ConfirmButton, EmptyState, ErrorBox, Loading, Pagination, Rating } from '../components/ui';

const STATUS = { published: 'ok', draft: 'warn', removed: 'bad' };

export default function Sell() {
  useTitle('Sell');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page')) || 1;
  const stats = useAsync(() => api.sellerStats(), []);
  const list = useAsync(() => api.sellerProducts({ page, limit: 10 }), [page]);
  const s = stats.data?.data;

  const toggle = async (p) => {
    try { await api.updateProduct(p.id, { status: p.status === 'published' ? 'draft' : 'published' }); toast(p.status === 'published' ? 'Moved to drafts' : 'Published'); list.reload(); }
    catch (e) { toast(e.message, 'error'); }
  };
  const remove = async (p) => {
    try { await api.deleteProduct(p.id); toast('Listing deleted'); list.reload(); stats.reload(); } catch (e) { toast(e.message, 'error'); }
  };

  return (
    <div>
      <div className="row between wrap">
        <h1>Sell your code</h1>
        <Link to="/sell/new" className="btn primary">New listing</Link>
      </div>

      <ErrorBox error={stats.error} retry={stats.reload} />
      {s && (
        <>
          <div className="stat-grid">
            <div className="card stat"><span className="muted small">Earnings</span><strong>{moneyPlain(s.totalEarningsCents)}</strong></div>
            <div className="card stat"><span className="muted small">Sales</span><strong>{s.totalSales}</strong></div>
            <div className="card stat"><span className="muted small">Listings (with drafts)</span><strong>{s.listings}</strong></div>
            <div className="card stat"><span className="muted small">Average rating</span><strong>{s.avgRating ? s.avgRating.toFixed(1) : '–'}</strong></div>
          </div>
          <div className="card pad-card">
            <h3>Earnings, last 30 days</h3>
            <BarChart data={s.last30Days} valueKey="earningsCents" label="Earnings per day" format={moneyPlain} />
            {!s.last30Days.some((d) => d.earningsCents > 0) && <p className="muted small">No sales in the last 30 days yet. Bars appear here when someone buys a listing.</p>}
            {s.topProducts.length > 0 && (
              <div className="top-products">
                <h4>Best sellers</h4>
                <ol>{s.topProducts.map((t) => <li key={t.id}><Link to={`/product/${t.id}`}>{t.title}</Link> <span className="muted">· {t.salesCount} sold · {moneyPlain(t.earningsCents)}</span></li>)}</ol>
              </div>
            )}
          </div>
        </>
      )}

      <h2>Your listings</h2>
      <ErrorBox error={list.error} retry={list.reload} />
      {list.loading && !list.data && <Loading />}
      {list.data && !list.data.data.length && <EmptyState title="You haven’t listed anything yet" action={<Link to="/sell/new" className="btn primary">Create your first listing</Link>}>Paste in a snippet you’re proud of, set a price (or make it free), and publish.</EmptyState>}
      {list.data?.data.length > 0 && (
        <div className="table-wrap card">
          <table className="sticky-actions">
            <thead><tr><th>Title</th><th>Status</th><th>Price</th><th>Sold</th><th>Rating</th><th /></tr></thead>
            <tbody>
              {list.data.data.map((p) => (
                <tr key={p.id}>
                  <td><Link to={`/product/${p.id}`}>{p.title}</Link></td>
                  <td><span className={`badge-pill ${STATUS[p.status]}`}>{p.status}</span></td>
                  <td>{money(p.priceCents)}</td>
                  <td>{p.salesCount}</td>
                  <td><Rating value={p.ratingAvg} count={p.ratingCount} /></td>
                  <td className="actions">
                    <Link to={`/sell/${p.id}/edit`} className="btn sm">Edit</Link>
                    {p.status !== 'removed' && <button className="btn sm" onClick={() => toggle(p)}>{p.status === 'published' ? 'Unpublish' : 'Publish'}</button>}
                    <ConfirmButton onConfirm={() => remove(p)}>Delete</ConfirmButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination meta={list.data?.meta} onPage={(p) => setParams({ page: p })} />
    </div>
  );
}
