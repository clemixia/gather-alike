import { useEffect } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ADMIN_PATH, RESET_PASSWORD_PATH } from '../../app/paths';
import { supabase } from '../../lib/supabase';
import { isRecoveryCallback } from '../../lib/passwordRecovery';
import VersionMark from '../../ui/VersionMark';

export default function AuthCallbackPage() {
  const navigate = useNavigate();
  const { hash, search } = useLocation();
  const recovery = isRecoveryCallback(new URL(window.location.href));

  useEffect(() => {
    if (recovery) return;

    async function handleCallback() {
      const params = new URLSearchParams(search);
      const target = params.get('next') === ADMIN_PATH ? ADMIN_PATH : '/home';
      const loginParams = new URLSearchParams();
      if (target === ADMIN_PATH) loginParams.set('next', ADMIN_PATH);
      const code = params.get('code');
      const fragment = new URLSearchParams(hash.slice(1));
      const errorDescription = params.get('error_description') ?? fragment.get('error_description');

      if (errorDescription) {
        loginParams.set('error', 'oauth');
        navigate(`/login?${loginParams}`, { replace: true });
        return;
      }

      if (supabase && code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);

        if (error) {
          loginParams.set('error', 'callback');
          navigate(`/login?${loginParams}`, { replace: true });
          return;
        }
      }

      navigate(target, { replace: true });
    }

    void handleCallback();
  }, [navigate, hash, search, recovery]);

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
