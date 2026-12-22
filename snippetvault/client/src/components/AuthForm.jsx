import { useState } from 'react';
import { api } from '../api.js';
import ThemeToggle from './ThemeToggle.jsx';
import Logo from './Logo.jsx';

export default function AuthForm({ onAuth, theme, onToggleTheme }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      onAuth(await (mode === 'login' ? api.login : api.register)(username, password));
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <div className="center">
      <div className="corner"><ThemeToggle theme={theme} onToggle={onToggleTheme} /></div>
      <form className="auth" onSubmit={submit}>
        <h1><Logo size={34} /></h1>
        <p className="muted">Keep the code and API requests you reuse in one searchable place.</p>
        {error && <div className="alert">{error}</div>}
        <label>Username<input value={username} onChange={(e) => setUsername(e.target.value)} autoFocus required /></label>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        <button className="btn primary" disabled={busy}>{mode === 'login' ? 'Log in' : 'Create account'}</button>
        <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
          {mode === 'login' ? "Need an account? Create one" : 'Already registered? Log in'}
        </button>
      </form>
    </div>
  );
}
