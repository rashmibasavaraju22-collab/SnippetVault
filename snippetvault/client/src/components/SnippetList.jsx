export default function SnippetList({ snippets, selectedId, onSelect, filtered }) {
  if (!snippets.length) {
    return (
      <div className="empty">
        <h2>{filtered ? 'No snippets match' : 'Nothing saved yet'}</h2>
        <p>{filtered ? 'Change the search or clear the filters in the sidebar.' : 'Save a code snippet or an API request and it will show up here.'}</p>
      </div>
    );
  }
  return (
    <ul className="list">
      {snippets.map((s, i) => (
        <li key={s.id} style={{ '--i': Math.min(i, 8) }}>
          <button className={`row-item ${s.id === selectedId ? 'sel' : ''}`} onClick={() => onSelect(s.id)}>
            <span className="row-title">{s.is_favorite && <i className="fav" aria-label="Favorite">★</i>}{s.title}</span>
            <span className="row-sub">
              {s.type === 'api' ? <b className={`m-${s.method}`}>{s.method}</b> : <span>{s.language}</span>}
              <span className="ellip">{s.type === 'api' ? s.url : s.description}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
