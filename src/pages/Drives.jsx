// Upcoming campus blood drives, with "I will attend" (PUT) and "cancel" (DELETE).
import { useEffect, useState } from 'react';
import { api, fmtTime } from '../api.js';
import { ActionButton, ErrorBox, Loading, LoginPrompt } from '../components/ui.jsx';
import { useAuth, useToast } from '../context.jsx';

export default function Drives() {
  const { user } = useAuth();
  const toast = useToast();
  const [events, setEvents] = useState(null);
  const [error, setError] = useState(null);
  const [askLogin, setAskLogin] = useState(false);

  useEffect(() => {
    api('/events').then((d) => setEvents(d.events)).catch(setError);
  }, [user?.id]);

  async function toggle(ev) {
    try {
      const result = await api(`/events/${ev._id}/attendance`, { method: ev.mine ? 'DELETE' : 'PUT' });
      // Update just this event in state; React re-renders the list.
      setEvents((list) => list.map((x) => (x._id === ev._id ? { ...x, ...result } : x)));
      toast(result.mine ? 'See you there! Eat well and drink water before donating.' : 'You are no longer marked as attending.');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  return (
    <>
      <h1 className="page-title">Blood drives</h1>
      <p className="muted">Upcoming campus drives organised by the health society.</p>
      <ErrorBox error={error} />
      {!events && !error && <Loading />}
      {events?.map((d) => {
        const date = new Date(`${d.date}T00:00:00`);
        return (
          <div className="item" key={d._id}>
            <div className="date-badge">{date.toLocaleDateString('en-GB', { weekday: 'short' })}<br />{date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</div>
            <div className="grow"><b>{d.title}, {d.venue}</b>
              <span className="muted">{fmtTime(d.startTime)} to {fmtTime(d.endTime)} · {d.organiser} · {d.going} going</span></div>
            {user
              ? <ActionButton className={`btn sm ${d.mine ? 'navy' : 'alt'}`} onClick={() => toggle(d)}>{d.mine ? 'You are going' : 'I will attend'}</ActionButton>
              : <button className="btn sm alt" type="button" onClick={() => setAskLogin(true)}>I will attend</button>}
          </div>
        );
      })}
      {events && !events.length && <div className="card">No drives are scheduled yet. Check back soon.</div>}
      {askLogin && <LoginPrompt onClose={() => setAskLogin(false)} />}
    </>
  );
}
