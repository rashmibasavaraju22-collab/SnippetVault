import ThemeToggle from './ThemeToggle.jsx';
import Logo from './Logo.jsx';

export default function Sidebar({ theme, onToggleTheme, stats, tags, filters, setFilters, user, onLogout, reset }) {
  const item = (label, active, onClick, count) => (
    <button className={`nav ${active ? 'active' : ''}`} onClick={onClick}>
      <span>{label}</span>{count != null && <small>{count}</small>}
    </button>
  );
  const none = !filters.type && !filters.favorite && !filters.language && !filters.tag;
  return (
    <aside>
      <div className="brand"><Logo /></div>
      <nav>
        {item('All snippets', none, reset, stats?.total)}
        {item('Favorites', filters.favorite === 'true', () => setFilters({ favorite: filters.favorite ? '' : 'true' }), stats?.favorites)}
        {item('API requests', filters.type === 'api', () => setFilters({ type: filters.type === 'api' ? '' : 'api' }), stats?.api)}
      </nav>
      <h4>Languages</h4>
      <nav>
        {stats?.languages.map((l) =>
          item(l.language, filters.language === l.language, () => setFilters({ language: filters.language === l.language ? '' : l.language }), l.count))}
      </nav>
      <h4>Tags</h4>
      <div className="tagcloud">
        {tags.map((t) => (
          <button key={t.name} className={`tag ${filters.tag === t.name ? 'active' : ''}`}
            onClick={() => setFilters({ tag: filters.tag === t.name ? '' : t.name })}>#{t.name} <small>{t.count}</small></button>
        ))}
        {!tags.length && <span className="muted small">Tags you add appear here</span>}
      </div>
      <div className="user"><span className="ellip">{user.username}</span><span className="user-actions"><ThemeToggle theme={theme} onToggle={onToggleTheme} /><button className="ghost" onClick={onLogout}>Log out</button></span></div>
    </aside>
  );
}
