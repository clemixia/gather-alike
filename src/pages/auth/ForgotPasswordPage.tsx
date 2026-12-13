import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { sendPasswordReset } from '../../lib/passwordRecovery';
import '../../styles/auth.css';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('sending');
    try {
      await sendPasswordReset(email.trim());
      setStatus('sent');
    } catch {
      setStatus('error');
    }
  }

  return (
    <main className="page auth-recovery">
      <section className="card stack">
        <h1>Forgot your password?</h1>
        <p>Enter your email to get a password reset link.</p>
        {status === 'sent' ? (
          <p role="status">If an account uses that email, a reset link will arrive shortly.</p>
        ) : (
          <form className="stack auth__field" onSubmit={submit}>
            <div>
              <label htmlFor="recovery-email">Email</label>
              <input className="input" id="recovery-email" name="email" type="email" autoComplete="email"
                value={email} onChange={(event) => setEmail(event.target.value)} required />
            </div>
            {status === 'error' && <p role="alert">We couldn’t request a reset link. Try again in a few minutes.</p>}
            <button className="button" type="submit" disabled={status === 'sending'}>
              {status === 'sending' ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
        )}
        <Link to="/login">Back to log in</Link>
      </section>
    </main>
  );
}
