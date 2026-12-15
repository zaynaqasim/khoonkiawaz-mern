// The donor finder form (home page and search page). It navigates to /search?group=..&area=..
// so search results have their own address that can be bookmarked or shared.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AREAS, BLOOD_GROUPS } from '../../shared/blood.js';
import { Options } from './ui.jsx';

export default function Finder({ group = 'O-', area = '' }) {
  const navigate = useNavigate();
  const [g, setG] = useState(group);
  const [a, setA] = useState(area);

  function submit(e) {
    e.preventDefault(); // stop the browser's full-page form submission; React Router changes the page instead
    navigate(`/search?${new URLSearchParams({ group: g, ...(a ? { area: a } : {}) })}`);
  }

  return (
    <form className="finder" role="search" onSubmit={submit}>
      <div>
        <label htmlFor="fg">Patient’s blood group</label>
        <select id="fg" value={g} onChange={(e) => setG(e.target.value)}>
          <Options values={BLOOD_GROUPS} />
        </select>
      </div>
      <div>
        <label htmlFor="fa">Area</label>
        <select id="fa" value={a} onChange={(e) => setA(e.target.value)}>
          <Options values={AREAS} empty="All areas" />
        </select>
      </div>
      <button className="btn" type="submit">Find donors</button>
    </form>
  );
}
