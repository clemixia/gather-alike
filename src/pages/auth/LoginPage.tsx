import { useLayoutEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { nativeApp, NATIVE_AUTH_REDIRECT, openNativeLogin } from '../../lib/nativeApp';
import { isSupabaseConfigured } from '../../lib/env';
import { friendlyError } from '../../lib/errors';
import GoogleMark from '../../features/auth/components/GoogleMark';
import Icon from '../../ui/Icon';
import VersionMark from '../../ui/VersionMark';
import WalkingSprite from '../../ui/WalkingSprite';
import '../../styles/auth.css';

type Mode = 'signin' | 'signup';

const MODES = ['signin', 'signup'] as const;
const COPY: Record<Mode, { heading: string; sub: string; action: string }> = {
  signin: {
    heading: 'Welcome back',
    sub: 'Your home is exactly where you left it.',
    action: 'Log in',
  },
  signup: {
    heading: 'Create your home',
    sub: 'It takes a minute. Your partner joins with a code afterwards.',
    action: 'Create account',
  },
};

export default function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get('mode') === 'signup' ? 'signup' : 'signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, []);

  if (!isSupabaseConfigured()) {
    return (
      <main className="page">
        <section className="card stack">
          <img className="auth__logo" src="/assets/logo/logo.png" alt="" width={58} height={58} />
          <h2>Supabase not configured</h2>
          <p className="muted">Add Supabase environment variables before using authentication.</p>
          <footer><VersionMark /></footer>
        </section>
      </main>
    );
  }

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setInfo(null);
  }

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;

    setBusy(true);
    setError(null);
    setInfo(null);

    try {
      if (mode === 'signin') {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (signInError) throw signInError;

        navigate('/home', { replace: true });
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });

        if (signUpError) throw signUpError;

        if (data.session) {
          navigate('/home', { replace: true });
        } else {
          setInfo('Account created. Check your email to confirm it, then come back and log in.');
        }
      }
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleLogin() {
    if (!supabase) return;

    setBusy(true);
    setError(null);
    setInfo(null);

    try {
      const embedded = Boolean(nativeApp());
      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: embedded ? NATIVE_AUTH_REDIRECT : `${window.location.origin}/auth/callback`,
          skipBrowserRedirect: embedded,
          queryParams: {
            prompt: 'select_account',
          },
        },
      });

      if (oauthError) throw oauthError;
      if (embedded) {
        const code = await openNativeLogin(data.url);
        const { error: sessionError } = await supabase.auth.exchangeCodeForSession(code);
        if (sessionError) throw sessionError;
        navigate('/home', { replace: true });
      }
    } catch (err) {
      setError(friendlyError(err));
      setBusy(false);
    }
  }

  const copy = COPY[mode];

  return (
    <div className="auth">
      <aside className="auth__art">
        <span className="auth__glow auth__glow--top" aria-hidden="true" />
        <span className="auth__glow auth__glow--bottom" aria-hidden="true" />

        <div className="auth__art-body">
          <img className="auth__logo" src="/assets/logo/logo.png" alt="" width={58} height={58} />

          <h2>A tiny home, just for the two of you</h2>
          <p>
            Walk around together, leave notes on the counter, and let your voices find each other
            when you stand close.
          </p>

          <ul className="auth__points">
            <li>
              <Icon name="lock" size={19} />
              Private to your couple
            </li>
            <li>
              <Icon name="phone" size={19} />
              Calls that open on their own
            </li>
            <li>
              <Icon name="sofa" size={19} />
              Rooms you decorate together
            </li>
          </ul>

          <div className="auth__parade">
            <WalkingSprite look="girl" direction="east" height={72} fps={9} />
            <WalkingSprite look="boy" direction="east" height={72} fps={9} />
          </div>
        </div>
      </aside>

      <main className="auth__panel">
        <div className="auth__form-wrap">
          <Link className="auth__back" to="/">
            <Icon name="arrowLeft" size={17} />
            Back home
          </Link>

          <div className="auth__brand">
            <img className="auth__logo" src="/assets/logo/logo.png" alt="" width={44} height={44} />
            <span>Our Tiny Home</span>
          </div>

          <h1 className="auth__heading auth__mode-copy">
            {MODES.map((view) => <span key={view} aria-hidden={mode !== view}>{COPY[view].heading}</span>)}
          </h1>
          <p className="auth__sub auth__mode-copy">
            {MODES.map((view) => <span key={view} aria-hidden={mode !== view}>{COPY[view].sub}</span>)}
          </p>

          <div className="auth__switch">
            <button
              type="button"
              aria-pressed={mode === 'signin'}
              onClick={() => switchMode('signin')}
            >
              Log in
            </button>
            <button
              type="button"
              aria-pressed={mode === 'signup'}
              onClick={() => switchMode('signup')}
            >
              Sign up
            </button>
          </div>

          <button
            className="button secondary"
            type="button"
            onClick={handleGoogleLogin}
            disabled={busy}
          >
            <GoogleMark size={18} />
            Continue with Google
          </button>

          <div className="auth__divider">or with your email</div>

          <form className="auth__form" onSubmit={handleEmailSubmit}>
            <div className="auth__field">
              <label htmlFor="auth-email">Email</label>
              <div className="auth__input">
                <Icon name="mail" size={18} />
                <input
                  id="auth-email"
                  className="input"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>
            </div>

            <div className="auth__field">
              <label htmlFor="auth-password">Password</label>
              <div className="auth__input">
                <Icon name="key" size={18} />
                <input
                  id="auth-password"
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'signin' ? 'Your password' : 'At least 8 characters'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={8}
                  required
                />
                <button
                  className="auth__peek"
                  type="button"
                  onClick={() => setShowPassword((shown) => !shown)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
                </button>
              </div>
              <p className="auth__hint" aria-hidden={mode !== 'signup'}>Eight characters or more. Anything you can remember.</p>
            </div>

            {error && (
              <p className="auth__alert auth__alert--error" role="alert">
                <Icon name="alert" size={18} />
                {error}
              </p>
            )}

            {info && (
              <p className="auth__alert auth__alert--info" role="status">
                <Icon name="check" size={18} strokeWidth={2.4} />
                {info}
              </p>
            )}

            <button className="button submit" type="submit" disabled={busy}>
              {busy ? (
                <>
                  <span className="auth__spinner" aria-hidden="true" />
                  Just a moment…
                </>
              ) : (
                <>
                  {copy.action}
                  <Icon name="arrowRight" size={18} />
                </>
              )}
            </button>
          </form>

          <p className="auth__note auth__mode-copy">
            <span aria-hidden={mode !== 'signin'}>
              No home yet?{' '}
              <button className="link-button" type="button" onClick={() => switchMode('signup')}>
                Create one
              </button>
              .
            </span>
            <span aria-hidden={mode !== 'signup'}>
              After this you will name your home and invite your partner with a private code.
            </span>
          </p>
        </div>
        <footer className="auth__footer"><VersionMark /></footer>
      </main>
    </div>
  );
}
