import { useMemo, useState } from 'react';
import hljs from 'highlight.js/lib/common';

export default function SnippetCard({ s, onEdit, onDelete, onFavorite, onTag }) {
  const [copied, setCopied] = useState('');
  const html = useMemo(() => {
    if (!s.code) return '';
    try {
      return hljs.getLanguage(s.language)
        ? hljs.highlight(s.code, { language: s.language }).value
        : hljs.highlightAuto(s.code).value;
    } catch { return s.code.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  }, [s.code, s.language]);

  async function copy(text, which) {
    await navigator.clipboard.writeText(text);
    setCopied(which); setTimeout(() => setCopied(''), 1400);
  }
  const curl = () => {
    const h = s.headers && typeof s.headers === 'object' ? Object.entries(s.headers).map(([k, v]) => ` -H '${k}: ${v}'`).join('') : '';
    const body = s.code && !['GET', 'HEAD'].includes(s.method) ? ` -d '${s.code.replace(/'/g, "'\\''")}'` : '';
    return `curl -X ${s.method} '${s.url}'${h}${body}`;
  };

  return (
    <article className="detail">
      <div className="card-head">
        <h2>{s.title}</h2>
        <button className={`star ${s.is_favorite ? 'on' : ''}`} onClick={onFavorite} aria-label={s.is_favorite ? "Remove from favorites" : "Add to favorites"} title={s.is_favorite ? "Remove from favorites" : "Add to favorites"}>★</button>
      </div>
      <div className="meta">
        <span className={`badge ${s.type}`}>{s.type === 'api' ? 'API' : 'Code'}</span>
        <span className="badge">{s.language}</span>
        <span className="muted small">Updated {new Date(s.updated_at.replace(' ', 'T') + 'Z').toLocaleDateString()}</span>
      </div>
      {s.description && <p className="desc">{s.description}</p>}
      {s.type === 'api' && (
        <div className="endpoint"><b className={`m-${s.method}`}>{s.method}</b> <code>{s.url}</code></div>
      )}
      {s.type === 'api' && s.headers && typeof s.headers === 'object' && (
        <pre className="hdrs">{Object.entries(s.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}</pre>
      )}
      {s.code && <pre className="code"><code className="hljs" dangerouslySetInnerHTML={{ __html: html }} /></pre>}
      {s.tags.length > 0 && <div className="tags">{s.tags.map((t) => <button key={t} className="tag" onClick={() => onTag(t)}>#{t}</button>)}</div>}
      <div className="actions">
        {s.code && <button className={`btn sm ${copied === "code" ? "done" : ""}`} onClick={() => copy(s.code, "code")}>{copied === 'code' ? 'Copied' : 'Copy code'}</button>}
        {s.type === 'api' && <button className={`btn sm ${copied === "curl" ? "done" : ""}`} onClick={() => copy(curl(), "curl")}>{copied === 'curl' ? 'Copied' : 'Copy as cURL'}</button>}
        <button className="btn sm" onClick={onEdit}>Edit snippet</button>
        <button className="btn sm danger" onClick={onDelete}>Delete snippet</button>
      </div>
    </article>
  );
}
