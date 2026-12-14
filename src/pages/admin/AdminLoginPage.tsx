import { useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ADMIN_PATH, AUTH_CALLBACK_PATH, FORGOT_PASSWORD_PATH } from '../../app/paths';
import GoogleMark from '../../features/auth/components/GoogleMark';
import { useAuthCooldown } from '../../features/auth/hooks/useAuthCooldown';
import { saveAdminGoogleFlow } from '../../lib/adminGoogleFlow';
import { adminSupabase, finishAdminGoogleSignIn, verifyAdminSignIn } from '../../lib/adminSupabase';
import { friendlyError } from '../../lib/errors';
import { NATIVE_AUTH_REDIRECT, nativeApp, openNativeLogin } from '../../lib/nativeApp';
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
  const { state } = useLocation();
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(typeof state?.error === 'string' ? state.error : '');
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
      const accessError = await verifyAdminSignIn();
      if (accessError) {
        setError(accessError);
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

  async function signInWithGoogle() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const embedded = Boolean(nativeApp());
      const { data, error: oauthError } = await adminSupabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: embedded ? NATIVE_AUTH_REDIRECT : window.location.origin + AUTH_CALLBACK_PATH,
          skipBrowserRedirect: true,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (oauthError || !data.url || !data.flowId) {
        throw oauthError ?? new Error('We couldn’t start Google sign-in. Please try again.');
      }

      if (!embedded) {
        saveAdminGoogleFlow(data.flowId);
        window.location.assign(data.url);
        return;
      }

      const code = await openNativeLogin(data.url);
      const accessError = await finishAdminGoogleSignIn(code, data.flowId);
      if (accessError) setError(accessError);
      else navigate(ADMIN_PATH, { replace: true });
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
        <button className="button secondary" type="button" onClick={() => void signInWithGoogle()} disabled={busy}>
          <GoogleMark />
          Continue with Google
        </button>
        <div className="auth__divider">or with your email</div>
        {error && <p className="auth__alert auth__alert--error" role="alert">{error}</p>}
        <form className="stack auth__field" onSubmit={signIn}>
          <div>
            <label htmlFor="admin-email">Staff email</label>
            <input className="input" id="admin-email" name="email" type="email" autoComplete="section-superadmin username" required />
          </div>
          <div>
            <label htmlFor="admin-password">Password</label>
            <input className="input" id="admin-password" name="password" type="password" autoComplete="section-superadmin current-password" required />
          </div>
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
