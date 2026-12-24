import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTitle } from '../hooks';
import { ErrorBox, Field } from '../components/ui';

function AuthForm({ mode }) {
  const isLogin = mode === 'login';
  useTitle(isLogin ? 'Log in' : 'Sign up');
  const { user, login, register } = useAuth();
  const nav = useNavigate();
  const from = useLocation().state?.from || '/';
  const [f, setF] = useState({ username: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  if (user) return <Navigate to={from} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      if (isLogin) await login({ email: f.email, password: f.password });
      else await register(f);
      nav(from, { replace: true });
    } catch (err) { setError(err); setBusy(false); }
  };
  const fe = error?.fields || {};

  return (
    <div className="auth card">
      <h1>{isLogin ? 'Welcome back' : 'Create your account'}</h1>
      <p className="muted">{isLogin ? 'Log in to buy, sell and open your library.' : 'Free to join. Buy snippets, or sell your own.'}</p>
      <form className="form" onSubmit={submit} noValidate>
        {!isLogin && <Field label="Username" error={fe.username} hint="3 to 30 letters, digits, _ or -"><input value={f.username} onChange={set('username')} autoComplete="username" autoFocus /></Field>}
        <Field label="Email" error={fe.email}><input type="email" value={f.email} onChange={set('email')} autoComplete="email" autoFocus={isLogin} /></Field>
        <Field label="Password" error={fe.password} hint={isLogin ? '' : 'At least 8 characters'}><input type="password" value={f.password} onChange={set('password')} autoComplete={isLogin ? 'current-password' : 'new-password'} /></Field>
        <ErrorBox error={error && !Object.keys(fe).length ? error : null} />
        <button className="btn primary block" disabled={busy}>{busy ? 'One moment…' : isLogin ? 'Log in' : 'Create account'}</button>
      </form>
      <p className="muted small center">
        {isLogin ? <>New here? <Link to="/register" state={{ from }} className="link">Create an account</Link></> : <>Already have an account? <Link to="/login" state={{ from }} className="link">Log in</Link></>}
      </p>
      {isLogin && (
        <p className="notice small">Demo logins: <code>buyer@snippetvault.test</code>, <code>seller@snippetvault.test</code> or <code>admin@snippetvault.test</code>, password <code>Password123</code>.</p>
      )}
    </div>
  );
}

export const Login = () => <AuthForm mode="login" />;
export const Register = () => <AuthForm mode="register" />;
