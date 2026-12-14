import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ADMIN_LOGIN_PATH } from '../../app/paths';
import { useAuth } from '../../features/auth/hooks/useAuth';
import { adminSupabase } from '../../lib/adminSupabase';
import ThemeSwitch from '../../ui/ThemeSwitch';
import AdminDashboard from './AdminDashboard';
import '../../styles/auth.css';
import '../../styles/admin.css';

type Access = 'checking' | 'allowed' | 'denied' | 'unavailable';

function AdminAccess() {
  const [access, setAccess] = useState<Access>('checking');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();

    async function checkAccess() {
      try {
        const { data, error } = await adminSupabase.rpc('is_superadmin').abortSignal(request.signal);
        if (!request.signal.aborted) {
          setAccess(error ? 'unavailable' : data === true ? 'allowed' : 'denied');
        }
      } catch {
        if (!request.signal.aborted) setAccess('unavailable');
      }
    }

    void checkAccess();
    return () => request.abort();
  }, [attempt]);

  if (access === 'checking') return <p role="status">Checking superadmin access…</p>;

  if (access === 'unavailable') {
    return (
      <>
        <p role="alert">We couldn’t verify superadmin access.</p>
        <button className="button" type="button" onClick={() => {
          setAccess('checking');
          setAttempt((current) => current + 1);
        }}>
          Try again
        </button>
      </>
    );
  }

  if (access === 'denied') {
    return <p role="status">This account doesn’t have superadmin access.</p>;
  }

  return <AdminDashboard />;
}

export default function AdminPage() {
  const { loading, userId, email, signOut } = useAuth(adminSupabase);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);

  if (!loading && !userId) return <Navigate to={ADMIN_LOGIN_PATH} replace />;

  async function logOut() {
    setSigningOut(true);
    setSignOutError(false);
    try {
      const result = await signOut('local');
      setSignOutError(Boolean(result?.error));
    } catch {
      setSignOutError(true);
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <main className="admin-page" aria-labelledby="admin-title">
      <header className="admin-header">
        <div>
          <Link className="admin-brand" to="/">
            <img src="/assets/logo/logo.png" alt="" width={26} height={26} /> Our Tiny Home
          </Link>
          <h1 id="admin-title">Superadmin dashboard</h1>
          {email && <p className="muted admin-email">{email}</p>}
        </div>
        <div className="admin-header__actions">
          <ThemeSwitch />
          {userId && <button type="button" className="button secondary small" disabled={signingOut} onClick={() => void logOut()}>
            {signingOut ? 'Logging out…' : 'Log out of superadmin'}
          </button>}
        </div>
      </header>
      {signOutError && <p role="alert">We couldn’t log out. Please try again.</p>}
      {loading ? <p role="status">Checking sign-in…</p> : <AdminAccess key={userId} />}
    </main>
  );
}
