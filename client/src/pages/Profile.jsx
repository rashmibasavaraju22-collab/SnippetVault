import { useState } from 'react';
import { api, setToken } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTitle } from '../hooks';
import { dateOnly } from '../utils';
import { ErrorBox, Field } from '../components/ui';

export default function Profile() {
  useTitle('Profile');
  const { user, refresh } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ username: user.username, email: user.email, password: '', currentPassword: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const fe = error?.fields || {};

  const save = async (e) => {
    e.preventDefault();
    const body = {};
    if (f.username !== user.username) body.username = f.username;
    if (f.email !== user.email) body.email = f.email;
    if (f.password) body.password = f.password;
    if (!Object.keys(body).length) return toast('Nothing to save');
    if (body.email || body.password) body.currentPassword = f.currentPassword;
    setBusy(true); setError(null);
    try {
      const res = await api.updateMe(body);
      if (res.data.token) setToken(res.data.token); // changing the password ends the old session, so keep this one on the new token
      await refresh();
      setF((x) => ({ ...x, password: '', currentPassword: '' }));
      toast('Profile saved');
    } catch (err) { setError(err); } finally { setBusy(false); }
  };

  return (
    <div className="narrow">
      <h1>Your profile</h1>
      <p className="muted">Member since {dateOnly(user.createdAt)} · {user.purchases} purchases · {user.listings} listings</p>
      <form className="card form" onSubmit={save} noValidate>
        <Field label="Username" error={fe.username}><input value={f.username} onChange={set('username')} /></Field>
        <Field label="Email" error={fe.email}><input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="New password" error={fe.password} hint="Leave empty to keep your current one"><input type="password" value={f.password} onChange={set('password')} autoComplete="new-password" /></Field>
        <Field label="Current password" error={fe.currentPassword} hint="Needed to change your email or password"><input type="password" value={f.currentPassword} onChange={set('currentPassword')} autoComplete="current-password" /></Field>
        <ErrorBox error={error && !Object.keys(fe).length ? error : null} />
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </form>
    </div>
  );
}
