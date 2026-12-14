import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { FORGOT_PASSWORD_PATH } from '../../app/paths';
import { friendlyError } from '../../lib/errors';
import { saveNewPassword, verifyPasswordReset } from '../../lib/passwordRecovery';
import ThemeSwitch from '../../ui/ThemeSwitch';
import '../../styles/auth.css';

export default function ResetPasswordPage() {
  const [status, setStatus] = useState<'checking' | 'ready' | 'invalid' | 'saving' | 'saved'>('checking');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void verifyPasswordReset().then((verified) => {
      if (active) setStatus(verified ? 'ready' : 'invalid');
    });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmation) {
      setError('The passwords don’t match.');
      return;
    }
    setError('');
    setStatus('saving');
    try {
      await saveNewPassword(password);
      setPassword('');
      setConfirmation('');
      setStatus('saved');
    } catch (failure) {
      setError(friendlyError(failure));
      setStatus('ready');
    }
  }

  return (
    <main className="page auth-recovery">
      <section className="card stack">
        <ThemeSwitch />
        <h1>Reset your password</h1>
        {status === 'checking' && <p role="status">Checking your reset link…</p>}
        {status === 'invalid' && (
          <>
            <p role="status">This reset link is invalid or expired.</p>
            <Link to={FORGOT_PASSWORD_PATH}>Request a new link</Link>
          </>
        )}
        {status === 'saved' && <p role="status">Password updated. You can now log in with your new password.</p>}
        {(status === 'ready' || status === 'saving') && (
          <form className="stack auth__field" onSubmit={submit}>
            <div>
              <label htmlFor="new-password">New password</label>
              <input className="input" id="new-password" name="password" type="password" autoComplete="new-password"
                minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
            </div>
            <div>
              <label htmlFor="confirm-password">Confirm new password</label>
              <input className="input" id="confirm-password" name="confirm-password" type="password" autoComplete="new-password"
                minLength={8} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
            </div>
            {error && <p role="alert">{error}</p>}
            <button className="button" type="submit" disabled={status === 'saving'}>
              {status === 'saving' ? 'Saving…' : 'Save new password'}
            </button>
          </form>
        )}
        <Link to="/login">Back to log in</Link>
      </section>
    </main>
  );
}
