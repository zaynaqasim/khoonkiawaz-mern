// Donor search (FR-8, FR-9) and "Contact donor" (FR-14). The search lives in the address: /search?group=O-&area=G-13
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, plural } from '../api.js';
import { COMPAT } from '../../shared/blood.js';
import Finder from '../components/Finder.jsx';
import { ActionButton, BloodBadge, ErrorBox, Loading, LoginPrompt } from '../components/ui.jsx';
import { useAuth, useToast } from '../context.jsx';

export default function Search() {
  const [params] = useSearchParams();
  const group = params.get('group') || '';
  const area = params.get('area') || '';
  const { user } = useAuth();
  const toast = useToast();
  const [donors, setDonors] = useState(null);
  const [error, setError] = useState(null);
  const [askLogin, setAskLogin] = useState(false);

  // Re-run the search whenever the group or area in the address changes.
  useEffect(() => {
    if (!group) return;
    setDonors(null);
    setError(null);
    api(`/donors?${new URLSearchParams({ group, ...(area ? { area } : {}) })}`)
      .then((d) => setDonors(d.donors))
      .catch(setError);
  }, [group, area, user?.id]);

  async function contact(donor) {
    try {
      const { message } = await api('/contacts', { method: 'POST', body: { donorId: donor.id } });
      toast(message);
    } catch (err) {
      toast(err.message, 'error'); // 409 already asked, 429 daily limit, 404 no longer available
    }
  }

  return (
    <>
      <h1 className="page-title">Search donors</h1>
      <Finder key={group + area} group={group || 'O-'} area={area} />

      {!group ? (
        <div className="note mt2">Choose the patient’s blood group and press <b>Find donors</b>. Results include every compatible blood group, and only donors who are available and past their waiting period.</div>
      ) : (
        <>
          {COMPAT[group] && (
            <p className="mt2"><b>Showing groups that can give to {group}:</b>{' '}
              {COMPAT[group].map((g) => <span key={g} className="chip red">{g}</span>)}</p>
          )}
          <div className="note">Only available donors past their eligibility interval are shown. Phone numbers are never displayed.</div>
          <ErrorBox error={error} />
          {!donors && !error && <Loading />}
          {donors && (
            <>
              <p className="muted" aria-live="polite">{plural(donors.length, 'donor')} found{area ? ` in ${area}` : ''}</p>
              {donors.map((d) => (
                <div className="item" key={d.id}>
                  <BloodBadge group={d.bloodGroup} />
                  <div className="grow"><b>{d.name}</b>
                    <span className="muted">{d.area} · {d.donationCount ? `${d.donationCount}-time donor` : 'New donor'}</span></div>
                  <span className="chip green">Available</span>
                  {user
                    ? <ActionButton onClick={() => contact(d)}>Contact donor</ActionButton>
                    : <button className="btn sm" type="button" onClick={() => setAskLogin(true)}>Contact donor</button>}
                </div>
              ))}
              {!donors.length && (
                <div className="card"><b>No eligible donors{area ? ' in this area' : ''} yet.</b>
                  <p className="muted">Try “All areas” or post an urgent request so matching donors are emailed.</p>
                  <Link className="btn sm" to="/requester">Post a request</Link></div>
              )}
            </>
          )}
        </>
      )}
      {askLogin && <LoginPrompt onClose={() => setAskLogin(false)} />}
    </>
  );
}
