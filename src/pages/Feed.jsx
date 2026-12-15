// Public feed of approved, unexpired requests (FR-11, FR-12), "I can donate" and reporting (FR-16).
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, fmtWhen, plural } from '../api.js';
import { BLOOD_GROUPS, REPORT_REASONS } from '../../shared/blood.js';
import { ActionButton, BloodBadge, Chip, ErrorBox, Loading, LoginPrompt, Options } from '../components/ui.jsx';
import { useAuth, useToast } from '../context.jsx';

export default function Feed() {
  const [params, setParams] = useSearchParams();
  const filter = params.get('group') || '';
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [requests, setRequests] = useState(null);
  const [error, setError] = useState(null);
  const [askLogin, setAskLogin] = useState(false);
  const [reporting, setReporting] = useState(null); // the request being reported

  const load = useCallback(() => {
    api(`/requests${filter ? `?group=${encodeURIComponent(filter)}` : ''}`)
      .then((d) => setRequests(d.requests))
      .catch(setError);
  }, [filter]);

  useEffect(() => {
    load();
  }, [load, user?.id]);

  async function offer(r) {
    try {
      const { message } = await api(`/requests/${r.id}/offers`, { method: 'POST' });
      toast(message);
      load();
    } catch (err) {
      toast(err.message, 'error');
      if (err.message.startsWith('Complete your donor profile')) navigate('/donor');
    }
  }

  return (
    <>
      <h1 className="page-title">Request feed</h1>
      <p className="muted">Only admin-approved requests appear here. Requests disappear at their deadline or when fulfilled.
        Pressing <b>I can donate</b> shares your phone number with that requester only.</p>

      <nav className="filters" aria-label="Filter by blood group">
        <button className={`btn sm${filter ? ' alt' : ''}`} type="button" onClick={() => setParams({})}>All</button>
        {BLOOD_GROUPS.map((g) => (
          <button key={g} className={`btn sm${filter === g ? '' : ' alt'}`} type="button" aria-pressed={filter === g} onClick={() => setParams({ group: g })}>{g}</button>
        ))}
      </nav>

      <ErrorBox error={error} />
      {!requests && !error && <Loading />}
      {requests?.map((r) => (
        <div className="item" key={r.id}>
          <BloodBadge group={r.patientBloodGroup} />
          <div className="grow"><b>{r.hospital}</b>
            <span className="muted">{plural(r.units, 'unit')} needed · Deadline: {fmtWhen(r.deadline)} · {r.area || 'All areas'}
              {r.offers ? ` · ${plural(r.offers, 'donor')} offered` : ''}</span></div>
          <Chip label="Urgent" />
          {r.mine ? <span className="chip">Your request</span>
            : r.offered ? <span className="chip green">You offered</span>
            : user ? (
              <>
                <ActionButton onClick={() => offer(r)}>I can donate</ActionButton>
                <button className="btn sm ghost" type="button" onClick={() => setReporting(r)}>Report</button>
              </>
            ) : (
              <>
                <button className="btn sm" type="button" onClick={() => setAskLogin(true)}>I can donate</button>
                <button className="btn sm ghost" type="button" onClick={() => setAskLogin(true)}>Report</button>
              </>
            )}
        </div>
      ))}
      {requests && !requests.length && <div className="card">No live requests{filter ? ` for ${filter}` : ''} right now.</div>}

      {askLogin && <LoginPrompt onClose={() => setAskLogin(false)} />}
      {reporting && <ReportDialog request={reporting} onClose={() => setReporting(null)} onSent={(msg) => { toast(msg); setReporting(null); }} />}
    </>
  );
}

function ReportDialog({ request, onClose, onSent }) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [error, setError] = useState(null);

  async function send(e) {
    e.preventDefault();
    try {
      const { message } = await api(`/requests/${request.id}/reports`, { method: 'POST', body: { reason, details } });
      onSent(message);
    } catch (err) {
      setError(err);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" role="dialog" aria-modal="true" aria-labelledby="rp-title" onSubmit={send} onClick={(e) => e.stopPropagation()}>
        <h2 id="rp-title" className="h3">Report this request</h2>
        <p className="muted">{request.hospital}. Tell the admins what looks wrong. They review every report.</p>
        <ErrorBox error={error} />
        <label htmlFor="reason">Reason</label>
        <select id="reason" value={reason} onChange={(e) => setReason(e.target.value)}><Options values={REPORT_REASONS} /></select>
        <div className="field"><label htmlFor="details">Details (optional)</label>
          <textarea id="details" rows="3" maxLength="300" value={details} onChange={(e) => setDetails(e.target.value)} /></div>
        <div className="actions mt"><button className="btn" type="submit">Send report</button>
          <button className="btn ghost" type="button" onClick={onClose}>Cancel</button></div>
      </form>
    </div>
  );
}
