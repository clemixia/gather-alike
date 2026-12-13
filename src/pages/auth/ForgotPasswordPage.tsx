import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { getPasswordResetRetryAt, sendPasswordReset } from '../../lib/passwordRecovery';
import '../../styles/auth.css';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [retryAt, setRetryAt] = useState(getPasswordResetRetryAt);
  const [now, setNow] = useState(Date.now);
  const secondsLeft = Math.max(0, Math.ceil((retryAt - now) / 1000));
  const coolingDown = secondsLeft > 0;

  useEffect(() => {
    const syncCooldown = () => {
      setRetryAt(getPasswordResetRetryAt());
      setNow(Date.now());
    };
    window.addEventListener('storage', syncCooldown);
    return () => window.removeEventListener('storage', syncCooldown);
  }, []);

  useEffect(() => {
    if (!coolingDown) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [coolingDown]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === 'sending') return;
    setStatus('sending');
    try {
      const request = sendPasswordReset(email.trim());
      setRetryAt(getPasswordResetRetryAt());
      setNow(Date.now());
      const outcome = await request;
      setStatus(outcome === 'requested' ? 'sent' : 'idle');
    } catch {
      setStatus('error');
    }
  }

  return (
    <main className="page auth-recovery">
      <section className="card stack">
        <h1>Forgot your password?</h1>
        <p>Enter your email to get a password reset link.</p>
        <form className="stack auth__field" onSubmit={submit}>
          <div>
            <label htmlFor="recovery-email">Email</label>
            <input className="input" id="recovery-email" name="email" type="email" autoComplete="email"
              value={email} onChange={(event) => setEmail(event.target.value)} disabled={status === 'sending'} required />
          </div>
          {status === 'sent' && <p role="status">If an account uses that email, check its inbox for a reset link.</p>}
          {status === 'error' && <p role="alert">We couldn’t confirm the request. Check your connection and try again.</p>}
          <button className="button" type="submit" disabled={status === 'sending' || coolingDown}>
            {status === 'sending' ? 'Sending…' : coolingDown ? `Try again in ${secondsLeft}s` : 'Send reset link'}
          </button>
        </form>
        <Link to="/login">Back to log in</Link>
      </section>
    </main>
  );
}
