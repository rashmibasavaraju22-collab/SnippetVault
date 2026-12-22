import { useState } from 'react';

const LANGS = ['javascript', 'typescript', 'python', 'java', 'c', 'cpp', 'csharp', 'go', 'rust', 'php', 'ruby', 'sql', 'bash', 'html', 'css', 'json', 'yaml', 'markdown', 'text'];
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

const hdrText = (h) => (h && typeof h === 'object' ? Object.entries(h).map(([k, v]) => `${k}: ${v}`).join('\n') : h || '');
function parseHdrs(text) {
  const out = {};
  text.split('\n').forEach((line) => {
    const i = line.indexOf(':');
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  });
  return Object.keys(out).length ? out : null;
}

export default function SnippetForm({ initial, onSave, onClose }) {
  const [f, setF] = useState({
    title: initial?.title || '', description: initial?.description || '', type: initial?.type || 'code',
    language: initial?.language || 'javascript', code: initial?.code || '', method: initial?.method || 'GET',
    url: initial?.url || '', headers: hdrText(initial?.headers), tags: (initial?.tags || []).join(', '),
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const isApi = f.type === 'api';

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    const payload = {
      title: f.title, description: f.description, type: f.type,
      language: isApi && f.language === 'javascript' && !initial ? 'json' : f.language, code: f.code,
      tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean),
      ...(isApi ? { method: f.method, url: f.url, headers: parseHdrs(f.headers) } : {}),
    };
    try { await onSave(payload); } catch (err) { setError(err.message); setBusy(false); }
  }

  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="dialog" onSubmit={submit}>
        <h2>{initial ? 'Edit snippet' : 'New snippet'}</h2>
        {error && <div className="alert">{error}</div>}
        <div className="seg">
          <button type="button" className={!isApi ? 'on' : ''} onClick={() => setF({ ...f, type: 'code' })}>Code snippet</button>
          <button type="button" className={isApi ? 'on' : ''} onClick={() => setF({ ...f, type: 'api' })}>API request</button>
        </div>
        <label>Title<input value={f.title} onChange={set('title')} required autoFocus maxLength={200} /></label>
        <label>Description<input value={f.description} onChange={set('description')} /></label>
        {isApi && (
          <div className="row">
            <label className="narrow">Method<select value={f.method} onChange={set('method')}>{METHODS.map((m) => <option key={m}>{m}</option>)}</select></label>
            <label className="grow">URL<input value={f.url} onChange={set('url')} placeholder="https://api.example.com/v1/users" /></label>
          </div>
        )}
        {isApi && <label>Headers, one per line as <code>Name: value</code><textarea rows={3} value={f.headers} onChange={set('headers')} spellCheck={false} /></label>}
        <label>Language
          <select value={f.language} onChange={set('language')}>{LANGS.map((l) => <option key={l}>{l}</option>)}</select>
        </label>
        <label>{isApi ? 'Request body or sample response' : 'Code'}
          <textarea rows={9} className="mono" value={f.code} onChange={set('code')} spellCheck={false} />
        </label>
        <label>Tags, separated by commas<input value={f.tags} onChange={set('tags')} placeholder="auth, utils, react" /></label>
        <div className="actions end">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{initial ? 'Save changes' : 'Save snippet'}</button>
        </div>
      </form>
    </div>
  );
}
