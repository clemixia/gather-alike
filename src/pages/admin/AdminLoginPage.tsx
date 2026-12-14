import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ADMIN_PATH, FORGOT_PASSWORD_PATH } from '../../app/paths';
import { useAuthCooldown } from '../../features/auth/hooks/useAuthCooldown';
import { adminSupabase } from '../../lib/adminSupabase';
import { friendlyError } from '../../lib/errors';
import { createPasswordLoginLimit } from '../../lib/passwordLoginLimit';
import ThemeSwitch from '../../ui/ThemeSwitch';
import '../../styles/auth.css';

const {
  getPasswordLoginRetryAt,
  recordPasswordLoginFailure,
  clearPasswordLoginFailures,
} = createPasswordLoginLimit('our-tiny-home:superadmin-login-attempts');

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { secondsLeft, syncCooldown } = useAuthCooldown(getPasswordLoginRetryAt);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    if (getPasswordLoginRetryAt() > Date.now()) {
      syncCooldown();
      return;
    }

    const form = new FormData(event.currentTarget);
    submitting.current = true;
    setBusy(true);
    setError('');

    try {
      const { error: loginError } = await adminSupabase.auth.signInWithPassword({
        email: String(form.get('email')).trim(),
        password: String(form.get('password')),
      });
      if (loginError) {
        if (recordPasswordLoginFailure(loginError)) {
          syncCooldown();
          return;
        }
        throw loginError;
      }

      clearPasswordLoginFailures();
      const { data: allowed, error: accessError } = await adminSupabase.rpc('is_superadmin');
      if (accessError || allowed !== true) {
        await adminSupabase.auth.signOut({ scope: 'local' });
        setError(accessError
          ? 'We couldn’t verify superadmin access. Please try again.'
          : 'This account doesn’t have superadmin access.');
        return;
      }

      navigate(ADMIN_PATH, { replace: true });
    } catch (failure) {
      setError(friendlyError(failure));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="page auth-recovery">
      <section className="card stack" aria-labelledby="admin-login-title">
        <ThemeSwitch />
        <h1 id="admin-login-title">Superadmin login</h1>
        <p className="muted">Sign in with your staff email and password.</p>
        <form className="stack auth__field" onSubmit={signIn}>
          <div>
            <label htmlFor="admin-email">Staff email</label>
            <input className="input" id="admin-email" name="email" type="email" autoComplete="section-superadmin username" required />
          </div>
          <div>
            <label htmlFor="admin-password">Password</label>
            <input className="input" id="admin-password" name="password" type="password" autoComplete="section-superadmin current-password" required />
          </div>
          {error && secondsLeft === 0 && <p className="auth__alert auth__alert--error" role="alert">{error}</p>}
          {secondsLeft > 0 && <p role="status">Too many login attempts. Try again when the countdown ends.</p>}
          <button type="submit" className="button" disabled={busy || secondsLeft > 0}>
            {busy ? 'Signing in…' : secondsLeft > 0 ? `Try again in ${secondsLeft}s` : 'Log in as superadmin'}
          </button>
        </form>
        <Link to={FORGOT_PASSWORD_PATH}>Forgot your password?</Link>
        <Link to="/">Back to Our Tiny Home</Link>
      </section>
    </main>
  );
}
