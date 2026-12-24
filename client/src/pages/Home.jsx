import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAsync, useTitle } from '../hooks';
import { fileName, highlight, LANG_LABEL } from '../utils';
import { ProductGrid, SkeletonGrid, ErrorBox, Price, Rating } from '../components/ui';

function Row({ title, query, more }) {
  const { data, error, loading, reload } = useAsync(() => api.products({ ...query, limit: 4 }), [JSON.stringify(query)]);
  return (
    <section className="section">
      <div className="section-head">
        <h2>{title}</h2>
        <Link to={more} className="link">See all</Link>
      </div>
      <ErrorBox error={error} retry={reload} />
      {loading ? <SkeletonGrid n={4} /> : data && <ProductGrid products={data.data} />}
    </section>
  );
}

function HeroWindow() {
  const { data } = useAsync(() => api.products({ sort: 'rating', minRating: 4, limit: 1 }), []);
  const p = data?.data[0];
  if (!p) return <div className="hero-code skeleton" aria-hidden="true" />;
  return (
    <Link to={`/product/${p.id}`} className="hero-code">
      <div className="code-bar">
        <span className="code-file">{fileName(p.title, p.language)}</span>
        <span className="code-lang">{LANG_LABEL[p.language] || p.language}</span>
        <span className="spacer" />
        <Price cents={p.priceCents} sticker />
      </div>
      <pre aria-hidden="true"><code className="hljs" dangerouslySetInnerHTML={{ __html: highlight(p.preview, p.language) }} /></pre>
      <div className="code-fade" />
      <div className="hero-code-foot">
        <div><strong>{p.title}</strong><div className="muted small">by {p.seller.username}</div></div>
        <Rating value={p.ratingAvg} count={p.ratingCount} />
      </div>
    </Link>
  );
}

export default function Home() {
  useTitle('');
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <h1>Code worth buying.</h1>
          <p>Developers sell the snippets, helpers and templates they are proud of. You read the first lines for free, pay once, and keep the full code.</p>
          <div className="row gap wrap">
            <Link to="/browse" className="btn primary lg">Browse snippets</Link>
            <Link to="/sell/new" className="btn lg">Sell yours</Link>
          </div>
        </div>
        <HeroWindow />
      </section>

      <Row title="Top rated" query={{ sort: 'rating', minRating: 4 }} more="/browse?sort=rating" />
      <Row title="Newest" query={{ sort: 'newest' }} more="/browse" />
      <Row title="Free to grab" query={{ free: 'true' }} more="/browse?free=true" />

      <section className="section how">
        <h2>How it works</h2>
        <ol className="steps">
          <li className="step"><span className="step-n">1</span><h3>Find</h3><p>Search by language, category or price. Every listing shows its first lines for free.</p></li>
          <li className="step"><span className="step-n">2</span><h3>Buy</h3><p>Add it to your cart and check out. The full code unlocks in your library right away.</p></li>
          <li className="step"><span className="step-n">3</span><h3>Sell</h3><p>Paste a snippet, set the price, publish. Your dashboard tracks sales and earnings.</p></li>
        </ol>
      </section>
    </>
  );
}
