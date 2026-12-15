// Forgot password (ask for a link) and Reset password (choose a new one) (FR-3).
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { passwordProblem } from '../../shared/blood.js';
import { ErrorBox, Field, invalid } from '../components/ui.jsx';
import { useToast } from '../context.jsx';

export function Forgot() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(null);
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    try {
      setDone(await api('/auth/forgot', { method: 'POST', body: { email: email.trim() } }));
    } catch (err) {
      setError(err);
    }
  }

  return (
    <div className="narrow">
      <h1 className="page-title">Forgot password</h1>
      {done ? (
        <div className="card">
          <p>{done.message}</p>
          {done.devLink && <div className="note">Demo mode: <Link to={done.devLink}>open the reset link</Link></div>}
          <Link className="btn" to="/login">Back to login</Link>
        </div>
      ) : (
        <form className="card" onSubmit={submit}>
          <ErrorBox error={error} />
          <label htmlFor="email">University email</label>
          <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn w100 mt" type="submit">Send reset link</button>
        </form>
      )}
    </div>
  );
}

export function Reset() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [errors, setErrors] = useState({});

  async function submit(e) {
    e.preventDefault();
    const problem = passwordProblem(password) || (password !== password2 ? 'The two passwords do not match.' : '');
    if (problem) return setErrors({ password: problem });
    try {
      const { message } = await api('/auth/reset', { method: 'POST', body: { token: params.get('token') || '', password } });
      toast(message);
      navigate('/login');
    } catch (err) {
      setErrors({ password: err.fields.password || err.message });
    }
  }

  return (
    <div className="narrow">
      <h1 className="page-title">Choose a new password</h1>
      <form className="card" onSubmit={submit} noValidate>
        <Field label="New password" name="password" error={errors.password} hint="At least 8 characters, with a letter and a number.">
          <input {...invalid(errors, 'password')} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label="Repeat new password" name="password2">
          <input id="password2" type="password" autoComplete="new-password" value={password2} onChange={(e) => setPassword2(e.target.value)} />
        </Field>
        <button className="btn w100 mt" type="submit">Save password</button>
      </form>
    </div>
  );
}
