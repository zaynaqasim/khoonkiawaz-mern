// Donor dashboard: profile (FR-4), availability (FR-5, FR-7) and contact requests (FR-14).
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, fmtDate, fmtWhen } from '../api.js';
import { AREAS, BLOOD_GROUPS, GENDERS, NAME_RE, PHONE_RE } from '../../shared/blood.js';
import { ActionButton, BloodBadge, ErrorBox, Field, Loading, Options, Tabs, invalid } from '../components/ui.jsx';
import { useAuth, useToast } from '../context.jsx';

const TABS = { profile: 'My Profile', availability: 'Availability', contacts: 'Contact Requests' };

export default function Donor() {
  const [params] = useSearchParams();
  const tab = TABS[params.get('tab')] ? params.get('tab') : 'profile';
  const { refresh } = useAuth();
  const toast = useToast();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => api('/donor').then(setProfile).catch(setError), []);
  useEffect(() => { load(); }, [load]);

  if (error) return <ErrorBox error={error} />;
  if (!profile) return <Loading />;

  if (!profile.isDonor) {
    return (
      <div className="card center-card">
        <h1 className="h2">Become a donor</h1>
        <p className="muted">Add your blood group and area so requesters can find you. Your phone number stays private.</p>
        <ActionButton className="btn" onClick={async () => {
          setProfile(await api('/donor/join', { method: 'POST' }));
          await refresh();
          toast('Thank you for joining as a donor! Please complete your profile.');
        }}>Join as a donor</ActionButton>
        <p className="mt"><Link to="/requester">Go to the requester dashboard</Link></p>
      </div>
    );
  }

  return (
    <>
      <Link className="switch-link" to="/requester">Requester dashboard →</Link>
      <h1 className="page-title">Donor dashboard</h1>
      <p className="muted">
        {profile.donationCount ? `${profile.donationCount}-time donor` : 'New donor'} · Next eligible: {profile.nextEligible ? fmtDate(profile.nextEligible) : 'now'} · {profile.isAvailable ? 'Available' : 'Unavailable'}
      </p>
      {!profile.complete && <div className="note warn">Your profile is incomplete, so you do not appear in search results yet.</div>}
      <Tabs tabs={TABS} current={tab} label="Donor sections" />
      {tab === 'profile' && <ProfileForm profile={profile} onSaved={(p) => { setProfile(p); refresh(); }} />}
      {tab === 'availability' && <Availability profile={profile} onChange={setProfile} />}
      {tab === 'contacts' && <Contacts />}
    </>
  );
}

function ProfileForm({ profile, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({
    name: profile.name || '', bloodGroup: profile.bloodGroup || '', gender: profile.gender || '',
    age: profile.age ?? '', area: profile.area || '', phone: profile.phone || '',
    lastDonationDate: profile.lastDonationDate ? profile.lastDonationDate.slice(0, 10) : '',
  });
  const [errors, setErrors] = useState({});
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const todayIso = new Date().toISOString().slice(0, 10);

  async function submit(e) {
    e.preventDefault();
    const errs = {};
    if (!NAME_RE.test(form.name.trim())) errs.name = 'Enter your full name (letters only).';
    if (!form.bloodGroup) errs.bloodGroup = 'Choose your blood group.';
    if (!form.gender) errs.gender = 'Choose your gender (it sets your waiting period).';
    if (!(Number(form.age) >= 18 && Number(form.age) <= 60)) errs.age = 'Donors must be between 18 and 60.';
    if (!form.area) errs.area = 'Choose your area.';
    if (!PHONE_RE.test(form.phone.trim())) errs.phone = 'Enter a valid number like 0300 1234567.';
    if (form.lastDonationDate && form.lastDonationDate > todayIso) errs.lastDonationDate = 'This date cannot be in the future.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    try {
      const saved = await api('/donor', { method: 'PUT', body: { ...form, age: Number(form.age), phone: form.phone.trim(), name: form.name.trim() } });
      toast(saved.message);
      onSaved(saved);
    } catch (err) {
      setErrors(err.fields);
      toast(err.message, 'error');
    }
  }

  return (
    <>
      <form className="card grid2" onSubmit={submit} noValidate>
        <Field label="Name" name="name" error={errors.name}><input {...invalid(errors, 'name')} autoComplete="name" value={form.name} onChange={set('name')} /></Field>
        <Field label="Blood group" name="bloodGroup" error={errors.bloodGroup}><select {...invalid(errors, 'bloodGroup')} value={form.bloodGroup} onChange={set('bloodGroup')}><Options values={BLOOD_GROUPS} empty="Choose" /></select></Field>
        <Field label="Gender" name="gender" error={errors.gender}><select {...invalid(errors, 'gender')} value={form.gender} onChange={set('gender')}><Options values={GENDERS} empty="Choose" /></select></Field>
        <Field label="Age" name="age" error={errors.age}><input {...invalid(errors, 'age')} type="number" min="18" max="60" value={form.age} onChange={set('age')} /></Field>
        <Field label="Area" name="area" error={errors.area}><select {...invalid(errors, 'area')} value={form.area} onChange={set('area')}><Options values={AREAS} empty="Choose" /></select></Field>
        <Field label="Last donation date" name="lastDonationDate" error={errors.lastDonationDate} hint="Leave empty if you have never donated.">
          <input {...invalid(errors, 'lastDonationDate')} type="date" max={todayIso} value={form.lastDonationDate} onChange={set('lastDonationDate')} />
        </Field>
        <Field label="Phone number (private)" name="phone" error={errors.phone}><input {...invalid(errors, 'phone')} type="tel" autoComplete="tel" placeholder="0300 1234567" value={form.phone} onChange={set('phone')} /></Field>
        <div className="end"><button className="btn" type="submit">Save profile</button></div>
      </form>
      <div className="note">Your phone number is never shown publicly. It is shared only when you accept a request or press “I can donate”.</div>
    </>
  );
}

function Availability({ profile, onChange }) {
  const toast = useToast();
  const update = async (path, body, method) => {
    const p = await api(path, { method, body });
    onChange(p);
    toast(p.message);
  };
  return (
    <>
      <div className="item">
        <div className="grow"><b>{profile.isAvailable ? 'You are available' : 'You are unavailable'}</b>
          <span className="muted">{profile.isAvailable ? 'Matching requesters can find you.' : 'You are hidden from search results.'} Last confirmed {fmtDate(profile.confirmedAt)}.</span></div>
        <button className={`switch${profile.isAvailable ? ' on' : ''}`} type="button" role="switch" aria-checked={profile.isAvailable} aria-label="Availability"
          onClick={() => update('/donor/availability', { available: !profile.isAvailable }, 'PATCH')} />
      </div>
      <div className="note">We email you every 90 days to confirm. No reply within 14 days marks you unavailable.</div>
      <ActionButton className="btn alt" onClick={() => update('/donor/confirm', undefined, 'POST')}>Confirm availability now</ActionButton>
    </>
  );
}

function Contacts() {
  const toast = useToast();
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => api('/contacts/received').then((d) => setList(d.contacts)).catch(setError), []);
  useEffect(() => { load(); }, [load]);

  async function answer(c, status) {
    try {
      const { message } = await api(`/contacts/${c.id}`, { method: 'PATCH', body: { status } });
      toast(message);
      load();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  if (error) return <ErrorBox error={error} />;
  if (!list) return <Loading />;
  if (!list.length) return <div className="card"><b>No pending contact requests.</b><p className="muted">When a requester contacts you, it appears here and we email you.</p></div>;
  return list.map((c) => (
    <div className="item" key={c.id}>
      {c.patientBloodGroup ? <BloodBadge group={c.patientBloodGroup} /> : <span className="bg">?</span>}
      <div className="grow"><b>{c.requesterName} asks you to donate</b>
        <span className="muted">{c.hospital || 'Hospital not given yet'} · {fmtWhen(c.createdAt)}</span></div>
      <ActionButton onClick={() => answer(c, 'accepted')}>Accept &amp; share my number</ActionButton>
      <ActionButton className="btn sm ghost" onClick={() => answer(c, 'declined')}>Decline</ActionButton>
    </div>
  ));
}
