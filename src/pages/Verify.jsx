// The confirmation link from the registration email: /verify?token=...
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';

export default function Verify() {
  const [params] = useSearchParams();
  const [result, setResult] = useState(null);
  const sent = useRef(false); // React StrictMode runs effects twice in development; send only once

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    api('/auth/verify', { method: 'POST', body: { token: params.get('token') || '' } })
      .then((d) => setResult({ ok: true, message: d.message }))
      .catch((err) => setResult({ ok: false, message: err.message }));
  }, [params]);

  return (
    <div className="card center-card">
      <h1 className="h2">{!result ? 'Confirming…' : result.ok ? 'Email confirmed' : 'Link not valid'}</h1>
      {result && <p className="muted">{result.message}</p>}
      {result && <Link className="btn" to="/login">Go to login</Link>}
    </div>
  );
}
