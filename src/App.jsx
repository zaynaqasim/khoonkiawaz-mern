// Client-side routing: which page component shows for each address.
// Protected pages are wrapped in <RequireAuth>, which sends guests to the login page
// and shows "Access restricted" to logged-in users without the right role (NFR-8).
// The server checks again on every API call, so hiding a page in React is never the only protection.
import { Component } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import { Loading } from './components/ui.jsx';
import { useAuth } from './context.jsx';
import Home from './pages/Home.jsx';
import Search from './pages/Search.jsx';
import Feed from './pages/Feed.jsx';
import Drives from './pages/Drives.jsx';
import About from './pages/About.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Verify from './pages/Verify.jsx';
import { Forgot, Reset } from './pages/Password.jsx';
import Donor from './pages/Donor.jsx';
import Requester from './pages/Requester.jsx';
import Admin from './pages/Admin.jsx';

function RequireAuth({ role, children }) {
  const { user } = useAuth();
  const { pathname, search } = useLocation();
  if (user === undefined) return <Loading />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />;
  if (role === 'admin' && user.role !== 'admin') return <Restricted text="This page needs an admin login. Role-based access keeps other users out." />;
  if (role === 'member' && user.role === 'admin') return <Restricted text="Admin accounts do not have this dashboard. Use a member account." />;
  return children;
}

function Restricted({ text }) {
  return (
    <div className="card center-card">
      <h1 className="h2">Access restricted</h1>
      <p className="muted">{text}</p>
      <Link className="btn" to="/">Back to home</Link>
    </div>
  );
}

function NotFound() {
  return (
    <div className="card center-card">
      <h1 className="h2">Page not found</h1>
      <p className="muted">The page you are looking for does not exist or has moved.</p>
      <Link className="btn" to="/">Back to home</Link>
    </div>
  );
}

/** If any component throws while rendering, show a friendly message instead of a blank white page. */
class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error('Page crashed:', error, info.componentStack);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card center-card">
        <h1 className="h2">Something went wrong</h1>
        <p className="muted">{this.state.error.message}</p>
        <button className="btn" type="button" onClick={() => window.location.reload()}>Reload the page</button>
      </div>
    );
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="search" element={<Search />} />
          <Route path="feed" element={<Feed />} />
          <Route path="drives" element={<Drives />} />
          <Route path="about" element={<About />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="verify" element={<Verify />} />
          <Route path="forgot" element={<Forgot />} />
          <Route path="reset" element={<Reset />} />
          <Route path="donor" element={<RequireAuth role="member"><Donor /></RequireAuth>} />
          <Route path="requester" element={<RequireAuth role="member"><Requester /></RequireAuth>} />
          <Route path="admin" element={<RequireAuth role="admin"><Admin /></RequireAuth>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </ErrorBoundary>
  );
}
