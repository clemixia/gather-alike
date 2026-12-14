import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ADMIN_PATH } from '../../app/paths';
import { useAuth } from '../../features/auth/hooks/useAuth';
import { supabase } from '../../lib/supabase';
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
        const { data, error } = await supabase.rpc('is_superadmin').abortSignal(request.signal);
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
    return (
      <>
        <p role="status">This account doesn’t have superadmin access.</p>
        <Link className="button" to={`/login?next=${ADMIN_PATH}`}>Log in with another account</Link>
      </>
    );
  }

  return (
    <>
      <p role="status">Superadmin access is active.</p>
      {email && <p className="muted">Signed in as {email}</p>}
    </>
  );
}

export default function AdminPage() {
  const { loading, userId, email } = useAuth();

  return (
    <main className="page auth-recovery">
      <section className="card stack" aria-labelledby="admin-title">
        <ThemeSwitch />
        <h1 id="admin-title">Superadmin</h1>
        {loading ? <p role="status">Checking sign-in…</p> : userId ? (
          <AdminAccess key={userId} email={email} />
        ) : (
          <>
            <p>Log in to check your superadmin access.</p>
            <Link className="button" to={`/login?next=${ADMIN_PATH}`}>Log in</Link>
          </>
        )}
        <Link to="/">Back to Our Tiny Home</Link>
      </section>
    </main>
  );
}
