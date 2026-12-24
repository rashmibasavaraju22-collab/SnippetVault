import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useAsync, useDebounced, useTitle } from '../hooks';
import { dateOnly, fileName, LANG_LABEL } from '../utils';
import { CodeBlock, Loading, EmptyState, ErrorBox } from '../components/ui';

function Viewer({ id }) {
  const toast = useToast();
  const { data, error, loading } = useAsync(() => api.code(id), [id]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const s = data.data;
  return (
    <div>
      <div className="row between wrap">
        <h2>{s.title}</h2>
        <Link to={`/product/${s.id}`} className="link small">View listing and review</Link>
      </div>
      <CodeBlock code={s.code} language={s.language} filename={fileName(s.title, s.language)}
        actions={<button className="btn sm" onClick={() => api.download(s.id).catch((e) => toast(e.message, 'error'))}>Download</button>} />
    </div>
  );
}

export default function Library() {
  useTitle('My library');
  const { id } = useParams();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const dq = useDebounced(q, 250);
  const { data, error, loading, reload } = useAsync(() => api.library({ q: dq, limit: 50 }), [dq]);
  const items = data?.data || [];

  // Open the first snippet by default on wide screens.
  useEffect(() => { if (!id && items.length && window.innerWidth > 860) nav(`/library/${items[0].id}`, { replace: true }); }, [id, items.length]); // eslint-disable-line

  if (loading && !data) return <Loading />;
  if (data && !items.length && !dq) {
    return <EmptyState title="Your library is empty" action={<Link to="/browse" className="btn primary">Browse snippets</Link>}>Snippets you buy appear here with their full code.</EmptyState>;
  }
  return (
    <div className="library">
      <h1>My library</h1>
      <ErrorBox error={error} retry={reload} />
      <div className="lib-grid">
        <div className={`lib-list ${id ? 'hide-sm' : ''}`}>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your snippets" aria-label="Search your library" />
          <ul>
            {items.map((s) => (
              <li key={s.id}>
                <Link to={`/library/${s.id}`} className={`lib-item ${String(s.id) === id ? 'on' : ''}`}>
                  <strong>{s.title}</strong>
                  <span className="muted small">{LANG_LABEL[s.language] || s.language} · bought {dateOnly(s.purchasedAt)}</span>
                </Link>
              </li>
            ))}
            {!items.length && <li className="muted small pad">No matches.</li>}
          </ul>
        </div>
        <div className="lib-view">
          {id ? <><Link to="/library" className="link small show-sm">← All snippets</Link><Viewer id={id} key={id} /></> : <p className="muted pad">Pick a snippet to see its code.</p>}
        </div>
      </div>
    </div>
  );
}
