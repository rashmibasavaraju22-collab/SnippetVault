import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useTheme } from '../context/ThemeContext';
import { api } from '../api/client';
import { useAsync, useDebounced } from '../hooks';
import { Loading } from './ui';

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="SnippetVault home">
      <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
        <rect width="32" height="32" rx="7" className="logo-bg" />
        <path d="M12 10l-5 6 5 6M20 10l5 6-5 6" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>snippet<b>vault</b></span>
    </Link>
  );
}

function ThemeToggle() {
  const { theme, toggle } = useTheme();
  return (
    <button className="icon-btn" onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title="Toggle theme">
      {theme === 'dark'
        ? <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
        : <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>}
    </button>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef();
  const nav = useNavigate();
  const loc = useLocation();
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  useEffect(() => {
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  return (
    <div className="menu" ref={ref}>
      <button className="btn sm user-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu">
        <span className="avatar">{user.username[0].toUpperCase()}</span>
        <span className="user-name">{user.username}</span>
      </button>
      {open && (
        <div className="menu-list" role="menu">
          <Link role="menuitem" to="/library">My library</Link>
          <Link role="menuitem" to="/orders">Orders</Link>
          <Link role="menuitem" to="/sell">Sell</Link>
          <Link role="menuitem" to="/profile">Profile</Link>
          {user.role === 'admin' && <Link role="menuitem" to="/admin">Admin</Link>}
          <button role="menuitem" onClick={() => { logout(); nav('/'); }}>Log out</button>
        </div>
      )}
    </div>
  );
}

const Icon = ({ d, extra }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} />{extra}</svg>
);
const ICONS = {
  browse: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  sell: 'M12 5v14M5 12h14',
  library: 'M4 4h5v16H4zM11 4h5v16h-5zM18.5 5.2l3 .8-3.8 13.8-3-.8',
  cart: 'M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 7H6',
  user: 'M20 21a8 8 0 0 0-16 0M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
};

function SearchBox() {
  const nav = useNavigate();
  const loc = useLocation();
  const onBrowse = loc.pathname === '/browse';
  const urlQ = onBrowse ? new URLSearchParams(loc.search).get('q') || '' : '';
  const [q, setQ] = useState(urlQ);
  const typed = useDebounced(q, 300);

  const go = (text) => {
    const next = new URLSearchParams(onBrowse ? loc.search : '');
    if (text) next.set('q', text); else next.delete('q');
    next.delete('page');
    nav(`/browse?${next}`, { replace: onBrowse });
  };
  // On the Browse page, results follow the typing. Elsewhere, Enter takes you there.
  useEffect(() => { if (onBrowse && typed.trim() !== urlQ) go(typed.trim()); /* eslint-disable-next-line */ }, [typed]);
  // Keep the box in step with the address (back button, "clear filters", links), without eating keystrokes.
  useEffect(() => { if (urlQ !== q && urlQ !== typed) setQ(urlQ); /* eslint-disable-next-line */ }, [urlQ]);

  return (
    <form className="header-search" onSubmit={(e) => { e.preventDefault(); go(q.trim()); }} role="search">
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search snippets" aria-label="Search the store" />
    </form>
  );
}

function CategoryStrip() {
  const { data } = useAsync(() => api.categories(), []);
  const { pathname, search } = useLocation();
  const active = pathname === '/browse' ? new URLSearchParams(search).get('category') : null;
  const cats = data?.data.filter((c) => c.productCount > 0) || [];
  if (!cats.length) return null;
  return (
    <nav className="cat-strip container" aria-label="Categories">
      {cats.map((c) => <Link key={c.slug} to={`/browse?category=${c.slug}`} className={active === c.slug ? 'on' : ''}>{c.name}</Link>)}
    </nav>
  );
}

export function Header() {
  const { user } = useAuth();
  const { count } = useCart();
  return (
    <header className="header">
      <div className="container header-inner">
        <Logo />
        <nav className="main-nav" aria-label="Main">
          <NavLink to="/browse">Browse</NavLink>
          <NavLink to="/sell">Sell</NavLink>
          {user && <NavLink to="/library">Library</NavLink>}
        </nav>
        <SearchBox />
        <ThemeToggle />
        <Link to="/cart" className="icon-btn cart-btn" aria-label={`Cart, ${count} items`}>
          <Icon d={ICONS.cart} />
          {count > 0 && <span className="badge">{count}</span>}
        </Link>
        {user ? <UserMenu /> : <><Link to="/login" className="btn sm">Log in</Link><Link to="/register" className="btn sm primary hide-sm">Sign up</Link></>}
      </div>
      <CategoryStrip />
    </header>
  );
}

// Phones get a bottom tab bar instead of the header links.
function TabBar() {
  const { user } = useAuth();
  const { count } = useCart();
  const tabs = [
    ['/browse', 'Browse', ICONS.browse], ['/sell', 'Sell', ICONS.sell],
    ...(user ? [['/library', 'Library', ICONS.library]] : []),
    ['/cart', 'Cart', ICONS.cart], [user ? '/profile' : '/login', user ? 'Account' : 'Log in', ICONS.user],
  ];
  return (
    <nav className="tabbar" aria-label="Main">
      {tabs.map(([to, label, d]) => (
        <NavLink key={to} to={to}>
          <span className="tab-icon"><Icon d={d} />{label === 'Cart' && count > 0 && <span className="badge">{count}</span>}</span>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <span>© SnippetVault. A student project: payments are simulated, no real money moves.</span>
        <a href="/api/docs" target="_blank" rel="noreferrer">API docs</a>
      </div>
    </footer>
  );
}

export function Layout() {
  const loc = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  return (
    <>
      <a href="#main" className="skip">Skip to content</a>
      <Header />
      <main id="main" tabIndex={-1} className="container main"><Outlet /></main>
      <Footer />
      <TabBar />
    </>
  );
}

// Sends logged-out visitors to the login page and brings them back afterwards.
export function RequireAuth({ children, admin }) {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <Loading />;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname + loc.search }} replace />;
  if (admin && user.role !== 'admin') return <Navigate to="/" replace />;
  return children;
}
