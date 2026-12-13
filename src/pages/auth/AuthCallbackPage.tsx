import { useEffect } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { RESET_PASSWORD_PATH } from '../../app/paths';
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