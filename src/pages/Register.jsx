// Registration with a university email (FR-1, FR-2).
// The form is checked here first (quick feedback), then again by the server (the check that really counts).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { NAME_RE, passwordProblem } from '../../shared/blood.js';
import { Field, invalid } from '../components/ui.jsx';

export default function Register() {
  const [form, setForm] = useState({ name: '', email: '', password: '', donor: true });
  const [errors, setErrors] = useState({});
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  function check() {
    const errs = {};
    if (!NAME_RE.test(form.name.trim())) errs.name = 'Enter your full name (letters only).';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = 'Enter your university email, e.g. name@seecs.edu.pk';
    const pw = passwordProblem(form.password);
    if (pw) errs.password = pw;
    return errs;
  }

  async function submit(e) {
    e.preventDefault();
    const errs = check();
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const result = await api('/auth/register', { method: 'POST', body: { ...form, name: form.name.trim(), email: form.email.trim() } });
      setDone({ ...result, email: form.email.trim() });
    } catch (err) {
      setErrors({ ...err.fields, ...(Object.keys(err.fields).length ? {} : { form: err.message }) }); // 409 / 422 from the server
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="card center-card">
        <h1 className="h2">Check your inbox</h1>
        <p className="muted">We sent a confirmation link to <b>{done.email}</b>. Click it to activate your account.</p>
        {done.devLink && (
          <div className="note">Demo mode: emails are saved in the admin panel’s Outbox instead of being sent.{' '}
            <Link to={done.devLink}>Open the confirmation link</Link></div>
        )}
        <Link className="btn" to="/login">Go to login</Link>
      </div>
    );
  }

  return (
    <div className="narrow">
      <h1 className="page-title">Create your account</h1>
      <div className="tabs"><Link to="/login">Log in</Link><Link className="on" to="/register" aria-current="page">Register</Link></div>
      <form className="card" onSubmit={submit} noValidate>
        {errors.form && <div className="note warn" role="alert">{errors.form}</div>}
        <Field label="Full name" name="name" error={errors.name}>
          <input {...invalid(errors, 'name')} autoComplete="name" value={form.name} onChange={set('name')} />
        </Field>
        <Field label="University email" name="email" error={errors.email}>
          <input {...invalid(errors, 'email')} type="email" autoComplete="email" placeholder="name@seecs.edu.pk" value={form.email} onChange={set('email')} />
        </Field>
        <Field label="Password" name="password" error={errors.password} hint="At least 8 characters, with a letter and a number.">
          <input {...invalid(errors, 'password')} type="password" autoComplete="new-password" value={form.password} onChange={set('password')} />
        </Field>
        <fieldset className="field"><legend>I want to</legend>
          <label className="check"><input type="checkbox" checked={form.donor} onChange={set('donor')} /> Donate blood</label>
          <label className="check"><input type="checkbox" checked disabled /> Post requests for a patient (every member can)</label>
        </fieldset>
        <button className="btn w100" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
      </form>
    </div>
  );
}
