// Log in (FR-3). Controlled inputs: React state holds what the user types.
import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { homeFor, useAuth, useToast } from '../context.jsx';

/** Only allow returning to our own pages, e.g. "/search?group=O-" (prevents open redirects). */
const safeNext = (next) => (next && /^\/(?!\/)[\w\-/?=&%.+]*$/.test(next) ? next : '');

export default function Login() {
  const { user, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={next || homeFor(user)} replace />;

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) return setError('Enter your email and password.');
    setBusy(true);
    try {
      const u = await login(email.trim(), password);
      toast(`Welcome back, ${u.name.split(' ')[0]}!`);
      navigate(next || homeFor(u), { replace: true });
    } catch (err) {
      setError(err.message); // 401 wrong password, 403 pending or suspended, 429 locked
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="narrow">
      <h1 className="page-title">Welcome back</h1>
      <div className="tabs"><Link className="on" to="/login" aria-current="page">Log in</Link><Link to="/register">Register</Link></div>
      <form className="card" onSubmit={submit} noValidate>
        {error && <div className="note warn" role="alert">{error}</div>}
        <div className="field"><label htmlFor="email">University email</label>
          <input id="email" type="email" autoComplete="username" placeholder="name@seecs.edu.pk" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="field"><label htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <p className="mt"><Link to="/forgot" className="muted">Forgot password?</Link></p>
        <button className="btn w100" type="submit" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
      <p className="muted mt">New here? <Link to="/register">Create an account</Link> with your university email.</p>
    </div>
  );
}
