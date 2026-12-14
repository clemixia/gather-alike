import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ADMIN_LOGIN_PATH, ADMIN_PATH, RESET_PASSWORD_PATH } from '../../app/paths';
import { clearAdminGoogleFlow, readAdminGoogleFlow } from '../../lib/adminGoogleFlow';
import { supabase } from '../../lib/supabase';
import { isRecoveryCallback } from '../../lib/passwordRecovery';
import VersionMark from '../../ui/VersionMark';

export default function AuthCallbackPage() {
  const navigate = useNavigate();
  const { hash, search } = useLocation();
  const recovery = isRecoveryCallback(new URL(window.location.href));
  const [adminFlowId] = useState(() => readAdminGoogleFlow(new URL(window.location.href)));
  const adminCallback = useRef<Promise<string | null> | null>(null);

  useEffect(() => {
    if (recovery) return;

    if (adminFlowId) {
      let active = true;
      if (!adminCallback.current) {
        clearAdminGoogleFlow();
        const code = new URLSearchParams(search).get('code');
        window.history.replaceState(window.history.state, '', window.location.pathname);
        const signInError = 'We couldn’t complete Google sign-in. Please try again.';
        adminCallback.current = code ? import('../../lib/adminSupabase')
          .then(({ finishAdminGoogleSignIn }) => finishAdminGoogleSignIn(code, adminFlowId))
          .catch(() => signInError) : Promise.resolve(signInError);
      }
      void adminCallback.current.then((error) => {
        if (!active) return;
        if (error) navigate(ADMIN_LOGIN_PATH, { replace: true, state: { error } });
        else navigate(ADMIN_PATH, { replace: true });
      });
      return () => { active = false; };
    }

    async function handleCallback() {
      const params = new URLSearchParams(search);
      const code = params.get('code');
      const fragment = new URLSearchParams(hash.slice(1));
      const errorDescription = params.get('error_description') ?? fragment.get('error_description');

      if (errorDescription) {
        navigate('/login?error=oauth', { replace: true });
        return;
      }

      if (supabase && code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);

        if (error) {
          navigate('/login?error=callback', { replace: true });
          return;
        }
      }

      navigate('/home', { replace: true });
    }

    void handleCallback();
  }, [navigate, hash, search, recovery, adminFlowId]);

  if (recovery) return <Navigate to={{ pathname: RESET_PASSWORD_PATH, search, hash }} replace />;

  return (
    <main className="page">
      <section className="card">
        <h1>Completing sign-in…</h1>
        <p className="muted">Just a moment 💕</p>
        <footer><VersionMark /></footer>
      </section>
    </main>
  );
}
