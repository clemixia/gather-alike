import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ADMIN_LOGIN_PATH } from '../../app/paths';
import { useAuth } from '../../features/auth/hooks/useAuth';
import SupportInbox from '../../features/support/SupportInbox';
import { adminSupabase } from '../../lib/adminSupabase';
import ThemeSwitch from '../../ui/ThemeSwitch';
import '../../styles/auth.css';

type Access = 'checking' | 'allowed' | 'denied' | 'unavailable';

function AdminAccess({ email }: { email: string | null }) {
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

  return (
    <>
      <p role="status">Superadmin access is active.</p>
      {email && <p className="muted">Signed in as {email}</p>}
      <SupportInbox />
    </>
  );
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
    <main className="page auth-recovery">
      <section className="card stack support-admin" aria-labelledby="admin-title">
        <ThemeSwitch />
        <h1 id="admin-title">Superadmin</h1>
        {loading ? <p role="status">Checking sign-in…</p> : (
          <>
            <AdminAccess key={userId} email={email} />
            <button type="button" className="button secondary" disabled={signingOut} onClick={() => void logOut()}>
              {signingOut ? 'Logging out…' : 'Log out of superadmin'}
            </button>
            {signOutError && <p role="alert">We couldn’t log out. Please try again.</p>}
          </>
        )}
        <Link to="/">Back to Our Tiny Home</Link>
      </section>
    </main>
  );
}
