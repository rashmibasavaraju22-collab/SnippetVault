import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useAsync, useTitle } from '../hooks';
import { dateOnly, fileName, LANG_LABEL, money } from '../utils';
import { CodeBlock, Loading, EmptyState, ErrorBox, Rating, StarInput, Tags, Price, ConfirmButton } from '../components/ui';

function Reviews({ product, onChanged }) {
  const { user } = useAuth();
  const toast = useToast();
  const { data, reload } = useAsync(() => api.reviews(product.id, { limit: 20 }), [product.id]);
  const mine = data?.data.find((r) => r.user.id === user?.id);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => { setRating(mine?.rating || 0); setComment(mine?.comment || ''); }, [mine?.id, mine?.rating, mine?.comment]);

  const changed = () => { reload(); onChanged(); };
  const submit = async (e) => {
    e.preventDefault();
    if (!rating) return setError(new Error('Pick a star rating first.'));
    setBusy(true); setError(null);
    try {
      if (mine) await api.updateReview(mine.id, { rating, comment }); else await api.addReview(product.id, { rating, comment });
      toast(mine ? 'Review updated' : 'Thanks for the review!');
      changed();
    } catch (err) { setError(err); } finally { setBusy(false); }
  };
  const remove = async () => {
    try { await api.deleteReview(mine.id); setRating(0); setComment(''); toast('Review deleted'); changed(); } catch (err) { setError(err); }
  };

  const s = data?.summary;
  return (
    <section className="section" id="reviews">
      <h2>Reviews</h2>
      {s && s.count > 0 && (
        <div className="review-summary">
          <div className="big-rating"><strong>{s.avg.toFixed(1)}</strong><Rating value={s.avg} count={s.count} size={18} /></div>
          <div className="dist">
            {[5, 4, 3, 2, 1].map((n) => (
              <div key={n} className="dist-row"><span>{n}★</span><div className="dist-bar"><div style={{ width: `${(s.distribution[n] / s.count) * 100}%` }} /></div><span className="muted">{s.distribution[n]}</span></div>
            ))}
          </div>
        </div>
      )}

      {product.owned && !product.isSeller && (
        <form className="card review-form" onSubmit={submit}>
          <h3>{mine ? 'Your review' : 'Leave a review'}</h3>
          <StarInput value={rating} onChange={setRating} />
          <textarea rows={3} maxLength={1000} placeholder="What did you use it for? Was it easy to adapt?" value={comment} onChange={(e) => setComment(e.target.value)} aria-label="Review comment" />
          <ErrorBox error={error} />
          <div className="row">
            <button className="btn primary" disabled={busy}>{mine ? 'Update review' : 'Post review'}</button>
            {mine && <ConfirmButton onConfirm={remove}>Delete review</ConfirmButton>}
          </div>
        </form>
      )}

      {data && data.data.length === 0 && <EmptyState title="No reviews yet">{product.owned ? 'Be the first to review it.' : 'Buy this snippet to leave the first review.'}</EmptyState>}
      <ul className="reviews">
        {data?.data.map((r) => (
          <li key={r.id} className="card review">
            <div className="row between"><strong>{r.user.username}</strong><span className="muted small">{dateOnly(r.createdAt)}</span></div>
            <Rating value={r.rating} count={1} text={false} />
            {r.comment && <p>{r.comment}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ProductDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { add, cart } = useCart();
  const nav = useNavigate();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.product(id), [id, user?.id]);
  const p = data?.data;
  useTitle(p?.title);

  // Owners get the code inline; buyers fetch it from the code endpoint.
  const [full, setFull] = useState(null);
  useEffect(() => {
    setFull(null);
    if (!p) return;
    if (p.code) setFull(p.code);
    else if (p.owned) api.code(p.id).then((r) => setFull(r.data.code)).catch(() => {});
  }, [p?.id, p?.owned, p?.code]); // eslint-disable-line

  if (loading && !p) return <Loading />;
  if (error?.status === 404) return <EmptyState title="Snippet not found" action={<Link to="/browse" className="btn">Browse snippets</Link>}>It may have been removed or unpublished.</EmptyState>;
  if (error) return <ErrorBox error={error} retry={reload} />;

  const canSee = !!full;
  const buyNow = async () => { if (!user) return nav('/login', { state: { from: `/product/${p.id}` } }); if (cart.items.some((i) => i.productId === p.id) || await add(p.id)) nav('/checkout'); };
  const addToCart = async () => { if (!user) return nav('/login', { state: { from: `/product/${p.id}` } }); await add(p.id); };

  return (
    <article className="product">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/browse">Browse</Link> / <Link to={`/browse?category=${p.category.slug}`}>{p.category.name}</Link></nav>
      <div className="product-grid">
        <header className="product-head">
          <h1>{p.title}</h1>
          <p className="muted by">
            by <Link to={`/browse?seller=${p.seller.username}`}>{p.seller.username}</Link> · listed {dateOnly(p.createdAt)} · {p.salesCount} sold
          </p>
          <div className="row gap"><Rating value={p.ratingAvg} count={p.ratingCount} size={16} />{p.ratingCount > 0 && <a href="#reviews" className="link small">Read reviews</a>}</div>
        </header>
        <aside className="buy-box card" aria-label="Buy this snippet">
          <div className="buy-price"><Price cents={p.priceCents} /></div>
          {p.isSeller ? (
            <>
              <p className="muted small">This is your listing ({p.status}).</p>
              <Link to={`/sell/${p.id}/edit`} className="btn primary block">Edit listing</Link>
            </>
          ) : p.owned ? (
            <>
              <p className="owned-note">✓ You own this snippet</p>
              <Link to={`/library/${p.id}`} className="btn primary block">Open in my library</Link>
            </>
          ) : (
            <>
              <button className="btn primary block" onClick={buyNow}>{p.priceCents === 0 ? 'Get it free' : `Buy now · ${money(p.priceCents)}`}</button>
              <button className="btn block" onClick={addToCart}>Add to cart</button>
              <p className="muted small">Instant access. Full code unlocks in your library.</p>
            </>
          )}
          <dl className="facts">
            <div><dt>Language</dt><dd>{LANG_LABEL[p.language] || p.language}</dd></div>
            <div><dt>Category</dt><dd>{p.category.name}</dd></div>
            <div><dt>Downloads</dt><dd>{p.downloads}</dd></div>
          </dl>
        </aside>
        <div className="product-body">
          <p className="description">{p.description}</p>
          <Tags tags={p.tags} />

          <h2 className="code-title">{canSee ? 'Full code' : 'Preview'}</h2>
          <CodeBlock code={canSee ? full : p.preview} language={p.language} locked={!canSee} filename={fileName(p.title, p.language)}
            actions={canSee && <button className="btn sm" onClick={() => api.download(p.id).catch((e) => toast(e.message, 'error'))}>Download</button>} />
          {!canSee && <p className="muted small lock-note">These are the first few lines. {p.isSeller ? '' : 'Buy this snippet to unlock the full code.'}</p>}
        </div>

      </div>
      <Reviews product={p} onChanged={reload} />
    </article>
  );
}
