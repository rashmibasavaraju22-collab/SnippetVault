import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAsync, useTitle } from '../hooks';
import { LANGUAGES, LANG_LABEL, pluralise } from '../utils';
import { ProductGrid, SkeletonGrid, EmptyState, ErrorBox, Pagination } from '../components/ui';

const SORTS = [
  ['newest', 'Newest'], ['popular', 'Most popular'], ['rating', 'Top rated'], ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low'],
];
const toCents = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? '' : Math.round(Number(v) * 100));
const toDollars = (c) => (c === '' || c == null ? '' : String(Number(c) / 100));

export default function Browse() {
  useTitle('Browse');
  const [params, setParams] = useSearchParams();
  const get = (k) => params.get(k) || '';
  const [filtersOpen, setFiltersOpen] = useState(false);
  const cats = useAsync(() => api.categories(), []);

  const set = (patch) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v === '' || v == null || v === false) next.delete(k); else next.set(k, v); }
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  const query = {
    q: get('q'), category: get('category'), language: get('language'), tag: get('tag'), seller: get('seller'),
    minPrice: get('minPrice'), maxPrice: get('maxPrice'), minRating: get('minRating'), free: get('free'),
    sort: get('sort') || 'newest', page: get('page') || 1, limit: 12,
  };
  const { data, error, loading, reload } = useAsync(() => api.products(query), [params.toString()]);

  const active = ['category', 'language', 'tag', 'seller', 'minPrice', 'maxPrice', 'minRating', 'free'].filter((k) => get(k));
  const clearAll = () => setParams({}, { replace: true });

  const filters = (
    <aside className="filters" aria-label="Filters">
      <div className="filter-group">
        <h4>Category</h4>
        <button className={`filter-opt ${!get('category') ? 'on' : ''}`} onClick={() => set({ category: '' })}>All categories</button>
        {cats.data?.data.map((c) => (
          <button key={c.slug} className={`filter-opt ${get('category') === c.slug ? 'on' : ''}`} onClick={() => set({ category: c.slug })}>
            {c.name} <small>{c.productCount}</small>
          </button>
        ))}
      </div>
      <div className="filter-group">
        <h4>Language</h4>
        <select value={get('language')} onChange={(e) => set({ language: e.target.value })} aria-label="Language">
          <option value="">Any language</option>
          {LANGUAGES.map((l) => <option key={l} value={l}>{LANG_LABEL[l]}</option>)}
        </select>
      </div>
      <div className="filter-group">
        <h4>Price (USD)</h4>
        <div className="row-2">
          <input type="number" min="0" step="1" placeholder="Min" aria-label="Minimum price" value={toDollars(get('minPrice'))} onChange={(e) => set({ minPrice: toCents(e.target.value) })} />
          <input type="number" min="0" step="1" placeholder="Max" aria-label="Maximum price" value={toDollars(get('maxPrice'))} onChange={(e) => set({ maxPrice: toCents(e.target.value) })} />
        </div>
        <label className="check"><input type="checkbox" checked={get('free') === 'true'} onChange={(e) => set({ free: e.target.checked ? 'true' : '' })} /> Free only</label>
      </div>
      <div className="filter-group">
        <h4>Minimum rating</h4>
        <select value={get('minRating')} onChange={(e) => set({ minRating: e.target.value })} aria-label="Minimum rating">
          <option value="">Any rating</option>
          <option value="4">4 stars and up</option>
          <option value="3">3 stars and up</option>
        </select>
      </div>
    </aside>
  );

  return (
    <div className="browse">
      <div className="browse-head">
        <h1>Browse snippets</h1>
        <div className="browse-tools">
          <select value={query.sort} onChange={(e) => set({ sort: e.target.value })} aria-label="Sort by">
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <button className="btn show-sm" onClick={() => setFiltersOpen(!filtersOpen)} aria-expanded={filtersOpen}>Filters{active.length ? ` (${active.length})` : ''}</button>
        </div>
      </div>

      <div className="browse-body">
        <div className={`filters-wrap ${filtersOpen ? 'open' : ''}`}>{filters}</div>
        <div className="results">
          {(active.length > 0 || get('q')) && (
            <div className="active-filters">
              {get('q') && <button className="chip x" onClick={() => set({ q: '' })}>“{get('q')}” ×</button>}
              {active.map((k) => <button key={k} className="chip x" onClick={() => set({ [k]: '' })}>{k === 'tag' ? `#${get(k)}` : k === 'free' ? 'Free only' : `${k}: ${k.endsWith('Price') ? `$${Number(get(k)) / 100}` : get(k)}`} ×</button>)}
              <button className="link" onClick={clearAll}>Clear all</button>
            </div>
          )}
          <ErrorBox error={error} retry={reload} />
          {data && <p className="muted small count">{pluralise(data.meta.total, 'snippet')}</p>}
          {loading && !data ? <SkeletonGrid /> : data && (data.data.length
            ? <div className={loading ? 'dim' : ''}><ProductGrid products={data.data} /></div>
            : <EmptyState title="No snippets match" action={<button className="btn" onClick={clearAll}>Clear filters</button>}>Try a different search, or remove a filter.</EmptyState>)}
          <Pagination meta={data?.meta} onPage={(p) => { set({ page: p }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
        </div>
      </div>
    </div>
  );
}
