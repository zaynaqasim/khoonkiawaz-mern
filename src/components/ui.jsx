// Small reusable components (props in, HTML out).
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

export function BloodBadge({ group }) {
  return <span className="bg" aria-label={`Blood group ${group}`}>{group}</span>;
}

const CHIP_COLOURS = {
  Live: 'green', Accepted: 'green', Active: 'green', Available: 'green',
  'Pending approval': 'amber', Pending: 'amber', Urgent: 'amber',
  Rejected: 'red', Removed: 'red', Declined: 'red', Suspended: 'red',
};
export function Chip({ label }) {
  return <span className={`chip ${CHIP_COLOURS[label] || ''}`}>{label}</span>;
}

/** A labelled form field with its error message underneath (NFR-5). */
export function Field({ label, name, error, hint, children }) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      {children}
      {hint && <div className="hint" id={`${name}-hint`}>{hint}</div>}
      <div className="err" id={`${name}-error`} role={error ? 'alert' : undefined}>{error || ''}</div>
    </div>
  );
}

/** Props for an <input>/<select> that marks it invalid and links it to its error message. */
export const invalid = (errors, name) => ({
  id: name,
  name,
  className: errors[name] ? 'bad' : undefined,
  'aria-invalid': errors[name] ? 'true' : undefined,
  'aria-describedby': errors[name] ? `${name}-error` : undefined,
});

export function Options({ values, empty }) {
  return (
    <>
      {empty !== undefined && <option value="">{empty}</option>}
      {values.map((v) => <option key={v} value={v}>{v}</option>)}
    </>
  );
}

export function Loading() {
  return <p className="loading" aria-live="polite">Loading…</p>;
}

export function ErrorBox({ error }) {
  if (!error) return null;
  return <div className="error-box" role="alert">{error.message || String(error)}</div>;
}

/** Tabs that live in the address (?tab=...), so each tab can be linked to and the Back button works. */
export function Tabs({ tabs, current, label }) {
  return (
    <nav className="tabs" aria-label={label}>
      {Object.entries(tabs).map(([key, text]) => (
        <Link key={key} to={`?tab=${key}`} className={current === key ? 'on' : undefined} aria-current={current === key ? 'page' : undefined}>
          {text}
        </Link>
      ))}
    </nav>
  );
}

/** Shown when a guest presses a button that needs an account. */
export function LoginPrompt({ onClose }) {
  const { pathname, search } = useLocation();
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="nl-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="nl-title" className="h3">Log in to continue</h2>
        <p className="muted">Only verified university members can contact donors or help with requests. This keeps phone numbers safe.</p>
        <div className="actions">
          <Link className="btn" to={`/login?next=${encodeURIComponent(pathname + search)}`}>Log in or register</Link>
          <button className="btn ghost" type="button" onClick={onClose} autoFocus>Not now</button>
        </div>
      </div>
    </div>
  );
}

/** A button that shows "Working…" while its async action runs, so it can't be double-clicked. */
export function ActionButton({ onClick, children, className = 'btn sm', ...rest }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={className}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await onClick();
        } finally {
          setBusy(false);
        }
      }}
      {...rest}
    >
      {busy ? 'Working…' : children}
    </button>
  );
}
