import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtTime, fmtWhen, plural } from '../api.js';
import Finder from '../components/Finder.jsx';
import { BloodBadge, ErrorBox } from '../components/ui.jsx';

export default function Home() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  // useEffect runs after the first render: fetch the live requests and next drive once.
  useEffect(() => {
    api('/home').then(setData).catch(setError);
  }, []);

  const drive = data?.nextDrive;
  return (
    <>
      <section className="hero">
        <div>
          <h1>When someone needs blood, find a donor on campus in two minutes.</h1>
          <p className="lead">Search verified students, faculty and staff with a compatible blood group who are eligible and available right now. Phone numbers stay private until a donor says yes.</p>
          <Finder />
          <p className="muted mt">No account needed to search. Log in to post a request or contact a donor.</p>
        </div>
        <aside className="live" aria-labelledby="live-title">
          <h2 id="live-title"><span className="dot" />Live requests ({data ? data.liveCount : '…'})</h2>
          {data?.live.map((r) => (
            <div className="row" key={r._id}>
              <BloodBadge group={r.patientBloodGroup} />
              <div><b>{r.hospital}</b><small>{plural(r.units, 'unit')} needed, {fmtWhen(r.deadline)}</small></div>
            </div>
          ))}
          {data && !data.live.length && <div className="row"><small>No live requests right now.</small></div>}
          <Link className="btn sm alt" to="/feed">See all requests</Link>
        </aside>
      </section>

      <section className="steps" aria-label="How it works">
        <div className="card"><h3>1. Post or search</h3><p className="muted">Enter the patient’s blood group and area, or post an urgent request with the hospital and deadline.</p></div>
        <div className="card"><h3>2. Admins approve</h3><p className="muted">The university health society checks each request so the feed stays real and current.</p></div>
        <div className="card"><h3>3. Donors consent</h3><p className="muted">Matching donors are emailed. A donor who accepts shares their number with you only.</p></div>
      </section>

      <section>
        <h2>Next campus blood drive</h2>
        <ErrorBox error={error} />
        {drive ? (
          <div className="item">
            <div className="date-badge">{new Date(`${drive.date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</div>
            <div className="grow"><b>{drive.title}, {drive.venue}</b>
              <span className="muted">{fmtTime(drive.startTime)} to {fmtTime(drive.endTime)}, {drive.organiser}</span></div>
            <Link className="btn sm ghost" to="/drives">All drives</Link>
          </div>
        ) : (
          data && <p className="muted">No drives are scheduled yet. Check back soon.</p>
        )}
      </section>
    </>
  );
}
