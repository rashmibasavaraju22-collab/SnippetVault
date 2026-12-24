import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { fileName, highlight, money, LANG_LABEL } from '../utils';
import { useToast } from '../context/ToastContext';

export const Spinner = ({ label = 'Loading' }) => <div className="spinner" role="status" aria-label={label} />;

export function Loading() {
  return <div className="center-pad"><Spinner /></div>;
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function ErrorBox({ error, retry }) {
  const ref = useRef(null);
  // Bring a new error into view, so a fixed bottom bar on phones never hides it.
  useEffect(() => { if (error) ref.current?.scrollIntoView({ block: 'center' }); }, [error]);
  if (!error) return null;
  return (
    <div className="error-box" role="alert" ref={ref}>
      <span>{error.message || String(error)}</span>
      {retry && <button className="btn sm" onClick={retry}>Try again</button>}
    </div>
  );
}

export function Field({ label, error, hint, children }) {
  return (
    <label className={`field ${error ? 'has-error' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && !error && <span className="field-hint">{hint}</span>}
      {error && <span className="field-error">{error}</span>}
    </label>
  );
}

export function Rating({ value, count, size = 14, text = true }) {
  const full = Math.round(value);
  return (
    <span className="rating" title={count ? `${value} out of 5 from ${count} reviews` : 'No reviews yet'}>
      <span className="stars" style={{ fontSize: size }} aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => <span key={i} className={i <= full && count ? 'on' : ''}>★</span>)}
      </span>
      {text && <span className="rating-text">{count ? `${value.toFixed(1)} (${count})` : 'New'}</span>}
    </span>
  );
}

export function StarInput({ value, onChange }) {
  return (
    <div className="star-input" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((i) => (
        <button type="button" key={i} role="radio" aria-checked={value === i} aria-label={`${i} star${i > 1 ? 's' : ''}`}
          className={i <= value ? 'on' : ''} onClick={() => onChange(i)}>★</button>
      ))}
    </div>
  );
}

export function Price({ cents, sticker }) {
  return <span className={`price ${cents === 0 ? 'free' : ''} ${sticker ? 'sticker' : ''}`}>{money(cents)}</span>;
}

export function Tags({ tags, linkTo = true }) {
  if (!tags?.length) return null;
  return (
    <div className="tags">
      {tags.map((t) => (linkTo
        ? <Link key={t} to={`/browse?tag=${encodeURIComponent(t)}`} className="tag">#{t}</Link>
        : <span key={t} className="tag">#{t}</span>))}
    </div>
  );
}

export function CodeBlock({ code, language, locked, maxHeight, actions, filename }) {
  const toast = useToast();
  const html = highlight(code, language);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); toast('Code copied'); } catch { toast('Copy failed. Select the code and copy it by hand.', 'error'); }
  };
  return (
    <div className={`codeblock ${locked ? 'locked' : ''}`}>
      <div className="code-bar">
        <span className="code-file">{filename || LANG_LABEL[language] || language}</span>
        {filename && <span className="code-lang">{LANG_LABEL[language] || language}</span>}
        <span className="spacer" />
        {!locked && <button className="btn sm" onClick={copy}>Copy</button>}
        {!locked && actions}
      </div>
      <pre style={maxHeight ? { maxHeight } : undefined} tabIndex={0}><code className="hljs" dangerouslySetInnerHTML={{ __html: html }} /></pre>
      {locked && <div className="code-fade" />}
    </div>
  );
}

export function ProductCard({ p }) {
  return (
    <Link to={`/product/${p.id}`} className="product-card">
      <div className="pc-tab">
        <span className="code-file">{fileName(p.title, p.language)}</span>
        <Price cents={p.priceCents} sticker />
      </div>
      <pre className="pc-preview" aria-hidden="true"><code className="hljs" dangerouslySetInnerHTML={{ __html: highlight(p.preview.split('\n').slice(0, 7).join('\n'), p.language) }} /></pre>
      <div className="pc-foot">
        <h3>{p.title}</h3>
        <div className="pc-meta">
          <Rating value={p.ratingAvg} count={p.ratingCount} />
          <span className="muted small">{LANG_LABEL[p.language] || p.language} · {p.seller.username}</span>
        </div>
      </div>
    </Link>
  );
}

export function ProductGrid({ products }) {
  return <div className="grid">{products.map((p) => <ProductCard key={p.id} p={p} />)}</div>;
}

export function SkeletonGrid({ n = 6 }) {
  return <div className="grid">{Array.from({ length: n }, (_, i) => <div key={i} className="skeleton" />)}</div>;
}

export function Pagination({ meta, onPage }) {
  if (!meta || meta.pages <= 1) return null;
  const { page, pages } = meta;
  const nums = [];
  for (let i = 1; i <= pages; i++) if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i);
  return (
    <nav className="pagination" aria-label="Pagination">
      <button className="btn sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      {nums.map((n, i) => (
        <span key={n}>
          {i > 0 && n - nums[i - 1] > 1 && <span className="muted">…</span>}
          <button className={`btn sm ${n === page ? 'primary' : ''}`} aria-current={n === page ? 'page' : undefined} onClick={() => onPage(n)}>{n}</button>
        </span>
      ))}
      <button className="btn sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
    </nav>
  );
}

// A button that asks "Sure?" before doing something you cannot undo.
export function ConfirmButton({ children, onConfirm, confirmLabel = 'Sure?', className = 'btn sm danger' }) {
  const [armed, setArmed] = useState(false);
  const timer = useRef();
  useEffect(() => () => clearTimeout(timer.current), []);
  const click = () => {
    if (armed) { clearTimeout(timer.current); setArmed(false); onConfirm(); return; }
    setArmed(true);
    timer.current = setTimeout(() => setArmed(false), 3000);
  };
  return <button type="button" className={`${className} ${armed ? 'armed' : ''}`} onClick={click}>{armed ? confirmLabel : children}</button>;
}

export function BarChart({ data, valueKey, label, format = (v) => v }) {
  const max = Math.max(1, ...data.map((d) => d[valueKey]));
  const w = 600, h = 140, gap = 3, bw = (w - gap * (data.length - 1)) / data.length;
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${w} ${h + 18}`} role="img" aria-label={label}>
        {data.map((d, i) => {
          const bh = (d[valueKey] / max) * h;
          return (
            <rect key={d.date} x={i * (bw + gap)} y={h - bh} width={bw} height={Math.max(bh, d[valueKey] ? 2 : 1)} rx="2"
              className={d[valueKey] ? 'bar' : 'bar zero'}><title>{`${d.date}: ${format(d[valueKey])}`}</title></rect>
          );
        })}
        <text x="0" y={h + 14} className="axis">{data[0]?.date.slice(5)}</text>
        <text x={w} y={h + 14} className="axis" textAnchor="end">{data.at(-1)?.date.slice(5)}</text>
      </svg>
      <figcaption>{label}</figcaption>
    </figure>
  );
}
