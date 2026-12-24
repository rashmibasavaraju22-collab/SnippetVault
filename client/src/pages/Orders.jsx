import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAsync, useTitle } from '../hooks';
import { dateOnly, moneyPlain } from '../utils';
import { Loading, EmptyState, ErrorBox, Pagination } from '../components/ui';

export function Orders() {
  useTitle('Orders');
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page')) || 1;
  const { data, error, loading, reload } = useAsync(() => api.orders({ page, limit: 10 }), [page]);
  if (loading && !data) return <Loading />;
  return (
    <div>
      <h1>Your orders</h1>
      <ErrorBox error={error} retry={reload} />
      {data && !data.data.length && <EmptyState title="No orders yet" action={<Link to="/browse" className="btn primary">Browse snippets</Link>}>When you buy something, the receipt shows up here.</EmptyState>}
      <ul className="stack">
        {data?.data.map((o) => (
          <li key={o.id} className="card order">
            <div className="row between">
              <Link to={`/orders/${o.id}`}><strong>Order #{o.id}</strong></Link>
              <span className="muted small">{dateOnly(o.createdAt)}</span>
            </div>
            <div className="muted small">{o.items.map((i) => i.title).join(', ')}</div>
            <div className="row between"><span className="badge-pill ok">Paid</span><strong>{o.totalCents ? moneyPlain(o.totalCents) : 'Free'}</strong></div>
          </li>
        ))}
      </ul>
      <Pagination meta={data?.meta} onPage={(p) => setParams({ page: p })} />
    </div>
  );
}

export function OrderDetail() {
  const { id } = useParams();
  const { data, error, loading } = useAsync(() => api.order(id), [id]);
  const o = data?.data;
  useTitle(o ? `Order #${o.id}` : 'Order');
  if (loading) return <Loading />;
  if (error?.status === 404) return <EmptyState title="Order not found" action={<Link to="/orders" className="btn">All orders</Link>} />;
  if (error) return <ErrorBox error={error} />;
  return (
    <div className="receipt card">
      <div className="success-mark" aria-hidden="true">✓</div>
      <h1>Thank you for your order</h1>
      <p className="muted">Order #{o.id} · {dateOnly(o.createdAt)} · ref {o.paymentRef}</p>
      <ul className="receipt-items">
        {o.items.map((i) => (
          <li key={i.productId} className="row between">
            <Link to={`/library/${i.productId}`}>{i.title}</Link>
            <span>{i.priceCents ? moneyPlain(i.priceCents) : 'Free'}</span>
          </li>
        ))}
      </ul>
      <div className="row between total"><strong>Total paid</strong><strong>{o.totalCents ? moneyPlain(o.totalCents) : 'Free'}</strong></div>
      <div className="row gap"><Link to="/library" className="btn primary">Open my library</Link><Link to="/browse" className="btn">Keep browsing</Link></div>
    </div>
  );
}
