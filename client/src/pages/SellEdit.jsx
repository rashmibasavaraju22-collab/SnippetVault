import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useAsync, useDebounced, useTitle } from '../hooks';
import { LANGUAGES, LANG_LABEL, detectLanguage } from '../utils';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorBox, Field, Loading } from '../components/ui';

const EMPTY = { title: '', description: '', language: 'javascript', categoryId: '', price: '5.00', tags: '', code: '', status: 'published' };

export default function SellEdit() {
  const { id } = useParams();
  const editing = !!id;
  useTitle(editing ? 'Edit listing' : 'New listing');
  const nav = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const cats = useAsync(() => api.categories(), []);
  const existing = useAsync(() => (editing ? api.product(id) : Promise.resolve(null)), [id]);
  const [f, setF] = useState(EMPTY);
  const [langTouched, setLangTouched] = useState(editing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const codeRef = useRef();

  useEffect(() => {
    const p = existing.data?.data;
    if (p) setF({ title: p.title, description: p.description, language: p.language, categoryId: p.category.id, price: (p.priceCents / 100).toFixed(2), tags: p.tags.join(', '), code: p.code || '', status: p.status === 'removed' ? 'draft' : p.status });
  }, [existing.data]);
  useEffect(() => { if (!editing && cats.data && !f.categoryId) setF((x) => ({ ...x, categoryId: cats.data.data[0].id })); }, [cats.data, editing]); // eslint-disable-line

  // Guess the language from pasted code until the seller picks one themselves.
  const dCode = useDebounced(f.code, 500);
  const guess = !langTouched ? detectLanguage(dCode) : null;
  useEffect(() => { if (guess) setF((x) => ({ ...x, language: guess })); }, [guess]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const onTab = (e) => {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const el = e.target, { selectionStart: a, selectionEnd: b } = el;
    const v = `${f.code.slice(0, a)}  ${f.code.slice(b)}`;
    setF({ ...f, code: v });
    requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = a + 2; });
  };

  const submit = async (e) => {
    e.preventDefault();
    const cents = Math.round(parseFloat(f.price || '0') * 100);
    if (cents < 0 || cents > 50000) return setError(Object.assign(new Error('Check the form'), { fields: { priceCents: cents < 0 ? 'Price cannot be negative' : 'Price can be at most $500' } }));
    if (Number.isNaN(cents)) return setError(Object.assign(new Error('Check the form'), { fields: { priceCents: 'Enter a price like 4.99, or 0 for free' } }));
    const body = {
      title: f.title.trim(), description: f.description.trim(), language: f.language, categoryId: Number(f.categoryId),
      priceCents: cents, code: f.code, status: f.status,
      tags: f.tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean),
    };
    setBusy(true); setError(null);
    try {
      const res = editing ? await api.updateProduct(id, body) : await api.createProduct(body);
      toast(editing ? 'Listing saved' : 'Listing created');
      nav(res.data.status === 'published' ? `/product/${res.data.id}` : '/sell');
    } catch (err) { setError(err); } finally { setBusy(false); }
  };

  if (editing && existing.loading) return <Loading />;
  if (editing && existing.error?.status === 404) return <EmptyState title="Listing not found" action={<Link to="/sell" className="btn">Back to my listings</Link>}>It may have been deleted.</EmptyState>;
  if (editing && existing.error) return <ErrorBox error={existing.error} retry={existing.reload} />;
  if (editing && existing.data && !existing.data.data.isSeller && user.role !== 'admin') {
    return <EmptyState title="You can only edit your own listings" action={<Link to={`/product/${id}`} className="btn">View listing</Link>}>This listing belongs to another seller.</EmptyState>;
  }
  const fe = error?.fields || {};
  const tagError = Object.entries(fe).find(([k]) => k.startsWith('tags'))?.[1];
  const lines = f.code ? f.code.split('\n').length : 0;

  return (
    <div className="narrow wide">
      <Link to="/sell" className="link small">← Back to my listings</Link>
      <h1>{editing ? 'Edit listing' : 'New listing'}</h1>
      <form className="card form" onSubmit={submit} noValidate>
        <Field label="Title" error={fe.title} hint={`${f.title.length} of 120 characters`}><input value={f.title} onChange={set('title')} maxLength={120} placeholder="e.g. Debounce and throttle helpers" autoFocus /></Field>
        <div className="row-3">
          <Field label="Category" error={fe.categoryId}>
            <select value={f.categoryId} onChange={set('categoryId')}>{cats.data?.data.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </Field>
          <Field label="Language" error={fe.language} hint={guess ? `Detected from your code: ${LANG_LABEL[guess]}` : ''}>
            <select value={f.language} onChange={(e) => { setLangTouched(true); set('language')(e); }}>{LANGUAGES.map((l) => <option key={l} value={l}>{LANG_LABEL[l]}</option>)}</select>
          </Field>
          <Field label="Price (USD)" error={fe.priceCents} hint="0 makes it free. Max 500.">
            <input value={f.price} onChange={set('price')} inputMode="decimal" />
          </Field>
        </div>
        <Field label="Description" error={fe.description} hint="What does it do, and when would someone want it? At least 10 characters.">
          <textarea rows={3} value={f.description} onChange={set('description')} maxLength={2000} />
        </Field>
        <Field label="Code" error={fe.code} hint={`${lines} lines. Only the first 8 lines are shown publicly; the rest unlocks when someone buys it.`}>
          <textarea ref={codeRef} className="code-input" rows={14} value={f.code} onChange={set('code')} onKeyDown={onTab} spellCheck={false} placeholder="Paste your snippet here" />
        </Field>
        <Field label="Tags" error={tagError} hint="Comma separated, up to 8. For example: react, hooks, storage">
          <input value={f.tags} onChange={set('tags')} />
        </Field>
        <fieldset className="radio-row">
          <legend>Visibility</legend>
          <label><input type="radio" name="status" checked={f.status === 'published'} onChange={() => setF({ ...f, status: 'published' })} /> Published (visible to everyone)</label>
          <label><input type="radio" name="status" checked={f.status === 'draft'} onChange={() => setF({ ...f, status: 'draft' })} /> Draft (only you can see it)</label>
        </fieldset>
        <ErrorBox error={error && !Object.keys(fe).length ? error : null} />
        <div className="row gap">
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : f.status === 'published' ? 'Publish listing' : 'Save draft'}</button>
          <Link to="/sell" className="btn">Cancel</Link>
        </div>
      </form>
    </div>
  );
}
