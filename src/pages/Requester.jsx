// Requester dashboard: post a request in three steps (FR-10, NFR-5), my requests (FR-12), contact status (FR-14).
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, fmtWhen, plural } from '../api.js';
import { AREAS, BLOOD_GROUPS, PHONE_RE } from '../../shared/blood.js';
import { ActionButton, BloodBadge, Chip, ErrorBox, Field, Loading, Options, Tabs, invalid } from '../components/ui.jsx';
import { useAuth, useToast } from '../context.jsx';

const TABS = { post: 'Post a Request', mine: 'My Requests', status: 'Contact Status' };

export default function Requester() {
  const [params] = useSearchParams();
  const tab = TABS[params.get('tab')] ? params.get('tab') : 'post';
  const { user } = useAuth();
  return (
    <>
      <Link className="switch-link" to="/donor">{user.isDonor ? 'Donor dashboard' : 'Become a donor'} →</Link>
      <h1 className="page-title">Requester dashboard</h1>
      <Tabs tabs={TABS} current={tab} label="Requester sections" />
      {tab === 'post' && <PostRequest />}
      {tab === 'mine' && <MyRequests />}
      {tab === 'status' && <ContactStatus />}
    </>
  );
}

// ---------- Step-by-step form. Each step is checked before moving on; the server checks everything again. ----------
const STEP_FIELDS = [['patientBloodGroup', 'units'], ['hospital', 'area', 'deadline'], ['contactPhone']];

function checkStep(step, f) {
  const e = {};
  if (step === 0) {
    if (!(Number(f.units) >= 1 && Number(f.units) <= 10 && Number.isInteger(Number(f.units)))) e.units = 'Enter between 1 and 10 units';
  }
  if (step === 1) {
    if (f.hospital.trim().length < 3) e.hospital = 'Enter the hospital name';
    if (!f.deadline) e.deadline = 'Choose a deadline';
    else if (new Date(f.deadline) <= new Date()) e.deadline = 'The deadline must be in the future';
  }
  if (step === 2 && !PHONE_RE.test(f.contactPhone.trim())) e.contactPhone = 'Enter a valid number like 0300 1234567';
  return e;
}

function PostRequest() {
  const toast = useToast();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [f, setF] = useState({ patientBloodGroup: 'O-', units: '', hospital: '', area: '', deadline: '', contactPhone: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setF({ ...f, [key]: e.target.value });

  function next() {
    const e = checkStep(step, f);
    setErrors(e);
    if (!Object.keys(e).length) setStep(step + 1);
  }

  async function submit(e) {
    e.preventDefault();
    for (let s = 0; s < 3; s++) {
      const errs = checkStep(s, f);
      if (Object.keys(errs).length) { setErrors(errs); setStep(s); return; }
    }
    setBusy(true);
    try {
      const { message } = await api('/requests', {
        method: 'POST',
        // datetime-local has no timezone: convert it to an exact moment (ISO, UTC) before sending
        body: { ...f, units: Number(f.units), deadline: new Date(f.deadline).toISOString(), contactPhone: f.contactPhone.trim() },
      });
      toast(message);
      navigate('?tab=mine');
    } catch (err) {
      // 422 from the server: show its messages and open the first step that has an error
      setErrors(err.fields);
      const first = STEP_FIELDS.findIndex((fields) => fields.some((k) => err.fields[k]));
      if (first >= 0) setStep(first);
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  const area = f.area || 'all areas';
  return (
    <>
      <div className="wiz" aria-hidden="true">
        {['Step 1: Patient', 'Step 2: Hospital', 'Step 3: Contact'].map((label, i) => (
          <span key={label} className={i === step ? 'on' : i < step ? 'done' : undefined}>{label}</span>
        ))}
      </div>
      <form className="card" onSubmit={submit} noValidate>
        {step === 0 && (
          <fieldset><legend>Step 1: Patient</legend>
            <Field label="Patient’s blood group" name="patientBloodGroup" error={errors.patientBloodGroup}>
              <select {...invalid(errors, 'patientBloodGroup')} value={f.patientBloodGroup} onChange={set('patientBloodGroup')}><Options values={BLOOD_GROUPS} /></select>
            </Field>
            <Field label="Units needed" name="units" error={errors.units}>
              <input {...invalid(errors, 'units')} type="number" min="1" max="10" value={f.units} onChange={set('units')} autoFocus />
            </Field>
          </fieldset>
        )}
        {step === 1 && (
          <fieldset><legend>Step 2: Hospital</legend>
            <Field label="Hospital" name="hospital" error={errors.hospital}>
              <input {...invalid(errors, 'hospital')} placeholder="e.g. PIMS, Islamabad" value={f.hospital} onChange={set('hospital')} autoFocus />
            </Field>
            <Field label="Area to notify donors in" name="area" error={errors.area}>
              <select {...invalid(errors, 'area')} value={f.area} onChange={set('area')}><Options values={AREAS} empty="All areas" /></select>
            </Field>
            <Field label="Deadline" name="deadline" error={errors.deadline}>
              <input {...invalid(errors, 'deadline')} type="datetime-local" value={f.deadline} onChange={set('deadline')} />
            </Field>
          </fieldset>
        )}
        {step === 2 && (
          <fieldset><legend>Step 3: Contact</legend>
            <Field label="Contact number" name="contactPhone" error={errors.contactPhone}>
              <input {...invalid(errors, 'contactPhone')} type="tel" placeholder="0300 1234567" value={f.contactPhone} onChange={set('contactPhone')} autoFocus />
            </Field>
            <div className="note">{f.patientBloodGroup} blood, {f.units} unit(s), {f.hospital} ({area}). Your request is shown publicly only after admin approval.</div>
          </fieldset>
        )}
        <div className="actions">
          {step > 0 && <button className="btn alt" type="button" onClick={() => { setErrors({}); setStep(step - 1); }}>Back</button>}
          {step < 2 && <button className="btn" type="button" onClick={next}>Next</button>}
          {step === 2 && <button className="btn" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Submit request'}</button>}
        </div>
      </form>
    </>
  );
}

function MyRequests() {
  const toast = useToast();
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => api('/requests/mine').then((d) => setList(d.requests)).catch(setError), []);
  useEffect(() => { load(); }, [load]);

  async function fulfil(r) {
    try {
      const { message } = await api(`/requests/${r.id}`, { method: 'PATCH', body: { status: 'fulfilled' } });
      toast(message);
      load();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  if (error) return <ErrorBox error={error} />;
  if (!list) return <Loading />;
  if (!list.length) return <div className="card">You have not posted any requests yet. <Link to="?tab=post">Post a request</Link>.</div>;
  return list.map((r) => (
    <div className="item" key={r.id}>
      <BloodBadge group={r.patientBloodGroup} />
      <div className="grow"><b>{r.hospital}</b>
        <span className="muted">{plural(r.units, 'unit')} · Deadline {fmtWhen(r.deadline)}{r.notifiedCount ? ` · ${plural(r.notifiedCount, 'donor')} emailed` : ''}</span>
        {r.offers.length > 0 && (
          <ul className="sub">
            {r.offers.map((o) => <li key={o.phone + o.name}><b>{o.name} ({o.bloodGroup})</b> can donate: {o.phone}</li>)}
          </ul>
        )}
      </div>
      <Chip label={r.state} />
      {r.state === 'Live' && <ActionButton className="btn sm alt" onClick={() => fulfil(r)}>Mark fulfilled</ActionButton>}
    </div>
  ));
}

function ContactStatus() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { api('/contacts/sent').then(setData).catch(setError); }, []);

  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  return (
    <>
      {data.contacts.map((c) => (
        <div className="item" key={c.id}>
          <BloodBadge group={c.bloodGroup} />
          <div className="grow">
            <b>{c.name}</b>
            <span className="muted">
              {c.status === 'accepted' ? `Accepted. Phone: ${c.phone} (shared with you only)`
                : c.status === 'pending' ? `Waiting for the donor to respond · sent ${fmtWhen(c.createdAt)}`
                : `Donor declined · sent ${fmtWhen(c.createdAt)}`}
            </span>
          </div>
          <Chip label={c.status[0].toUpperCase() + c.status.slice(1)} />
        </div>
      ))}
      {!data.contacts.length && <div className="card">You have not contacted any donors yet. <Link to="/search">Search donors</Link>.</div>}
      <div className="note">You have used {data.usedToday} of {data.limit} contact requests today.</div>
    </>
  );
}
