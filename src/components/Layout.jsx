// Header, navigation and footer shared by every page. <Outlet /> is where the current page renders.
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, useToast } from '../context.jsx';

export default function Layout() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false); // close the mobile menu after navigating
    window.scrollTo(0, 0);
  }, [pathname]);

  const links = [
    ['/', 'Home'],
    ['/search', 'Search Donors'],
    ['/feed', 'Request Feed'],
    ['/drives', 'Blood Drives'],
    ['/about', 'About & FAQs'],
  ];
  if (user?.role === 'admin') links.push(['/admin', 'Admin Panel']);
  else if (user) links.push([user.isDonor ? '/donor' : '/requester', 'My Dashboard']);

  const onDashboard = ['/donor', '/requester'].includes(pathname);

  async function doLogout() {
    await logout();
    toast('You are logged out.');
    navigate('/');
  }

  return (
    <>
      <a className="skip" href="#main">Skip to main content</a>
      <header>
        <div className="wrap bar">
          <Link className="brand" to="/">
            <img src="/logo.svg" alt="" width="28" height="34" />KhoonKiAwaz
          </Link>
          <button className="burger" id="burger" type="button" aria-label="Open menu" aria-expanded={menuOpen} aria-controls="nav" onClick={() => setMenuOpen(!menuOpen)}>
            &#9776;
          </button>
          <nav id="nav" aria-label="Main" className={menuOpen ? 'open' : undefined}>
            {links.map(([to, label]) => (
              <NavLink key={to} to={to} end className={({ isActive }) => (isActive || (label === 'My Dashboard' && onDashboard) ? 'on' : undefined)}>
                {label}
              </NavLink>
            ))}
            {user ? (
              <button className="btn sm alt" type="button" onClick={doLogout}>Log out</button>
            ) : (
              user === null && <Link to="/login" className="btn sm">Login / Register</Link>
            )}
          </nav>
        </div>
      </header>
      <main id="main">
        <div className="wrap">
          <Outlet />
        </div>
      </main>
      <footer>
        <div className="wrap foot">
          <p>KhoonKiAwaz is a university blood donor network. Final medical screening always happens at the hospital.</p>
          <p><Link to="/about">About &amp; FAQs</Link> · <Link to="/drives">Blood drives</Link> · CS313 Web Engineering, Fall 2026 (NUST SEECS)</p>
        </div>
      </footer>
    </>
  );
}
