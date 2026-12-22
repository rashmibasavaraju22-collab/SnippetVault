import { useCallback, useEffect, useState } from 'react';
import { api, hasToken, setToken } from './api.js';
import AuthForm from './components/AuthForm.jsx';
import Sidebar from './components/Sidebar.jsx';
import SnippetCard from './components/SnippetCard.jsx';
import SnippetList from './components/SnippetList.jsx';
import SnippetForm from './components/SnippetForm.jsx';
import ThemeToggle from './components/ThemeToggle.jsx';
import { useTheme } from './theme.js';

export default function App() {
  const [theme, toggleTheme] = useTheme();
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(hasToken());
  const [snippets, setSnippets] = useState([]);
  const [tags, setTags] = useState([]);
  const [stats, setStats] = useState(null);
  const [filters, setFilters] = useState({ q: '', type: '', language: '', tag: '', favorite: '' });
  const [editing, setEditing] = useState(null); // null | 'new' | snippet
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState(null);

  const logout = () => { setToken(null); setUser(null); setSnippets([]); };

  useEffect(() => {
    if (!hasToken()) return;
    api.me().then((r) => setUser(r.user)).catch(logout).finally(() => setBooting(false));
  }, []);

  const load = useCallback(async () => {
    try {
      const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
      const [s, t, st] = await Promise.all([api.list(params), api.tags(), api.stats()]);
      setSnippets(s); setTags(t); setStats(st); setError('');
    } catch (e) {
      if (e.status === 401) logout(); else setError(e.message);
    }
  }, [filters]);

  useEffect(() => {
    if (!user) return;
    const t = setTimeout(load, 200); // debounce search typing
    return () => clearTimeout(t);
  }, [user, load]);

  const onAuth = ({ token, user }) => { setToken(token); setUser(user); };

  async function save(data) {
    if (editing && editing !== 'new') await api.update(editing.id, data);
    else await api.create(data);
    setEditing(null);
    load();
  }
  async function remove(s) {
    if (!confirm(`Delete "${s.title}"? This can't be undone.`)) return;
    await api.remove(s.id); load();
  }
  async function favorite(s) { await api.favorite(s.id); load(); }

  if (booting) return <div className="center muted">Loading</div>;
  if (!user) return <AuthForm onAuth={onAuth} theme={theme} onToggleTheme={toggleTheme} />;

  const selected = snippets.find((x) => x.id === selectedId) || snippets[0];
  const set = (patch) => setFilters((f) => ({ ...f, ...patch }));

  return (
    <div className="layout">
      <Sidebar stats={stats} tags={tags} filters={filters} setFilters={set} user={user} onLogout={logout} theme={theme} onToggleTheme={toggleTheme}
        reset={() => setFilters({ q: '', type: '', language: '', tag: '', favorite: '' })} />
      <main>
        <header className="topbar">
          <input className="search" placeholder="Search titles, code and URLs" aria-label="Search snippets" value={filters.q}
            onChange={(e) => set({ q: e.target.value })} />
          <button className="btn primary" onClick={() => setEditing('new')}>New snippet</button>
        </header>
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="split">
          <SnippetList snippets={snippets} selectedId={selected?.id} onSelect={setSelectedId}
            filtered={Object.values(filters).some(Boolean)} />
          {selected && (
            <SnippetCard key={selected.id} s={selected} onEdit={() => setEditing(selected)} onDelete={() => remove(selected)}
              onFavorite={() => favorite(selected)} onTag={(tag) => set({ tag })} />
          )}
        </div>
      </main>
      {editing && <SnippetForm initial={editing === 'new' ? null : editing} onSave={save} onClose={() => setEditing(null)} />}
    </div>
  );
}
