// Admin panel: moderate requests (FR-11, FR-13, FR-15), reports and users (FR-16), blood drives, and the email outbox.
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, fmtTime, fmtWhen, plural } from '../api.js';
import { ActionButton, BloodBadge, Chip, ErrorBox, Field, Loading, Tabs, invalid } from '../components/ui.jsx';
import { useToast } from '../context.jsx';

const TABS = { pending: 'Pending Requests', live: 'Live Requests', reports: 'Reports', users: 'Users', events: 'Events', outbox: 'Email Outbox' };

/** Loads data from the API, and gives a reload function to call after every change. */
function useData(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const reload = useCallback(() => api(path).then(setData).catch(setError), [path]);
  useEffect(() => { setData(null); reload(); }, [reload]);
  return [data, error, reload];
}

export default function Admin() {
  const [params] = useSearchParams();
  const tab = TABS[params.get('tab')] ? params.get('tab') : 'pending';
  const [stats, , reloadStats] = useData('/admin/stats');
  const labels = { ...TABS };
  if (stats?.pending) labels.pending += ` (${stats.pending})`;
  if (stats?.reported) labels.reports += ` (${stats.reported})`;

  return (
    <>
      <h1 className="page-title">Admin panel</h1>
      <div className="stats">
        <div className="stat"><b>{stats ? stats.donors : '…'}</b><span>Registered donors</span></div>
        <div className="stat"><b>{stats ? stats.live : '…'}</b><span>Live requests</span></div>
        <div className="stat"><b>{stats?.fulfilRate ?? '–'}{stats?.fulfilRate != null && '%'}</b><span>Requests fulfilled</span></div>
        <div className="stat"><b>{stats?.activeRate ?? '–'}{stats?.activeRate != null && '%'}</b><span>Donors confirmed in 90 days</span></div>
      </div>
      <Tabs tabs={labels} current={tab} label="Admin sections" />
      {(tab === 'pending' || tab === 'live') && <RequestsTab key={tab} view={tab} onChange={reloadStats} />}
      {tab === 'reports' && <ReportsTab onChange={reloadStats} />}
      {tab === 'users' && <UsersTab />}
      {tab === 'events' && <EventsTab />}
      {tab === 'outbox' && <OutboxTab />}
    </>
  );
}

function RequestsTab({ view, onChange }) {
  const toast = useToast();
  const [data, error, reload] = useData(`/admin/requests?view=${view}`);
  async function act(r, action) {
    try {
      const { message } = await api(`/admin/requests/${r.id}`, { method: 'PATCH', body: { action } });
      toast(message);
      reload();
      onChange();
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  if (!data.requests.length) return <div className="card">{view === 'pending' ? 'All caught up. No requests are waiting.' : 'No live requests.'}</div>;
  return data.requests.map((r) => (
    <div className="item" key={r.id}>
      <BloodBadge group={r.patientBloodGroup} />
      <div className="grow"><b>{r.hospital}, {plural(r.units, 'unit')}</b>
        <span className="muted">Deadline {fmtWhen(r.deadline)} · {r.area || 'All areas'} · posted by {r.requesterName} · {r.contactPhone}</span></div>
      {view === 'pending' ? (
        <>
          <ActionButton onClick={() => act(r, 'approve')}>Approve</ActionButton>
          <ActionButton className="btn sm ghost" onClick={() => act(r, 'reject')}>Reject</ActionButton>
        </>
      ) : (
        <ActionButton className="btn sm ghost" onClick={() => act(r, 'remove')}>Remove</ActionButton>
      )}
    </div>
  ));
}

function ReportsTab({ onChange }) {
  const toast = useToast();
  const [data, error, reload] = useData('/admin/reports');
  async function act(r, action) {
    const { message } = await api(`/admin/reports/${r.requestId}`, { method: 'PATCH', body: { action } });
    toast(message);
    reload();
    onChange();
  }
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  if (!data.reports.length) return <div className="card">No open reports.</div>;
  return data.reports.map((r) => (
    <div className="item" key={r.requestId}>
      <BloodBadge group={r.patientBloodGroup} />
      <div className="grow"><b>{r.patientBloodGroup} request, {r.hospital}</b>
        <span className="muted">{r.reasons}{r.details ? `: ${r.details}` : ''} · Reported by {plural(r.count, 'user')} · posted by {r.poster}</span></div>
      <ActionButton className="btn sm ghost" onClick={() => act(r, 'dismiss')}>Dismiss</ActionButton>
      <ActionButton onClick={() => act(r, 'suspend')}>Remove &amp; suspend</ActionButton>
    </div>
  ));
}

function UsersTab() {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [data, error, reload] = useData(`/admin/users?q=${encodeURIComponent(search)}`);
  async function toggle(u) {
    try {
      const { message } = await api(`/admin/users/${u.id}`, { method: 'PATCH', body: { status: u.status === 'active' ? 'suspended' : 'active' } });
      toast(message);
      reload();
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  return (
    <>
      <form className="actions" role="search" onSubmit={(e) => { e.preventDefault(); setSearch(query.trim()); }}>
        <label htmlFor="uq" className="sr-only">Search users</label>
        <input id="uq" className="grow-input" placeholder="Search by name or email" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button className="btn sm navy" type="submit">Search</button>
      </form>
      <ErrorBox error={error} />
      {!data ? <Loading /> : (
        <div className="table-wrap mt">
          <table>
            <thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Role</th><th scope="col">Contacts (24h)</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Action</span></th></tr></thead>
            <tbody>
              {data.users.map((u) => (
                <tr key={u.id}>
                  <td>{u.name}</td><td>{u.email}</td>
                  <td>{u.role === 'admin' ? 'Admin' : u.isDonor ? 'Donor, requester' : 'Requester'}</td>
                  <td>{u.contactsToday}</td>
                  <td><Chip label={u.status[0].toUpperCase() + u.status.slice(1)} /></td>
                  <td>{u.role !== 'admin' && u.status !== 'pending' && (
                    <ActionButton className="btn sm ghost" onClick={() => toggle(u)}>{u.status === 'active' ? 'Suspend' : 'Restore'}</ActionButton>
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

const EMPTY_EVENT = { title: '', venue: '', date: '', startTime: '09:00', endTime: '15:00', organiser: 'University Health Society' };

function EventsTab() {
  const toast = useToast();
  const [data, error, reload] = useData('/events');
  const [ev, setEv] = useState(EMPTY_EVENT);
  const [errors, setErrors] = useState({});
  const set = (key) => (e) => setEv({ ...ev, [key]: e.target.value });

  async function create(e) {
    e.preventDefault();
    try {
      const { message } = await api('/admin/events', { method: 'POST', body: ev });
      toast(message);
      setEv(EMPTY_EVENT);
      setErrors({});
      reload();
    } catch (err) {
      setErrors(err.fields);
      toast(err.message, 'error');
    }
  }
  async function remove(d) {
    await api(`/admin/events/${d._id}`, { method: 'DELETE' });
    toast('Blood drive deleted.');
    reload();
  }

  return (
    <>
      <form className="card grid2" onSubmit={create} noValidate>
        <Field label="Event title" name="title" error={errors.title}><input {...invalid(errors, 'title')} placeholder="Winter blood drive" value={ev.title} onChange={set('title')} /></Field>
        <Field label="Venue" name="venue" error={errors.venue}><input {...invalid(errors, 'venue')} value={ev.venue} onChange={set('venue')} /></Field>
        <Field label="Date" name="date" error={errors.date}><input {...invalid(errors, 'date')} type="date" value={ev.date} onChange={set('date')} /></Field>
        <Field label="Organiser" name="organiser" error={errors.organiser}><input {...invalid(errors, 'organiser')} value={ev.organiser} onChange={set('organiser')} /></Field>
        <Field label="Start time" name="startTime" error={errors.startTime}><input {...invalid(errors, 'startTime')} type="time" value={ev.startTime} onChange={set('startTime')} /></Field>
        <Field label="End time" name="endTime" error={errors.endTime}><input {...invalid(errors, 'endTime')} type="time" value={ev.endTime} onChange={set('endTime')} /></Field>
        <div><button className="btn" type="submit">Post blood drive</button></div>
      </form>
      <h2 className="mt2">Upcoming drives</h2>
      <ErrorBox error={error} />
      {!data ? <Loading /> : data.events.map((d) => (
        <div className="item" key={d._id}>
          <div className="date-badge">{new Date(`${d.date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</div>
          <div className="grow"><b>{d.title}, {d.venue}</b><span className="muted">{fmtTime(d.startTime)} to {fmtTime(d.endTime)} · {d.going} going · {d.organiser}</span></div>
          <ActionButton className="btn sm ghost" onClick={() => remove(d)}>Delete</ActionButton>
        </div>
      ))}
    </>
  );
}

function OutboxTab() {
  const [data, error] = useData('/admin/outbox');
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  return (
    <div className="outbox">
      <div className="note">With MAIL_DRIVER=outbox, emails are saved here instead of being sent. Set MAIL_DRIVER=smtp to send real email.</div>
      {data.emails.map((m) => (
        <details key={m._id}>
          <summary>{m.subject} <span className="muted">to {m.to} · {fmtWhen(m.createdAt)}</span></summary>
          <pre>{m.body}</pre>
        </details>
      ))}
      {!data.emails.length && <div className="card">No emails yet.</div>}
    </div>
  );
}
