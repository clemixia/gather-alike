import { useId, useState, type FormEvent } from 'react';
import { adminSupabase } from '../../lib/adminSupabase';
import { friendlyError } from '../../lib/errors';

async function requestTestAccount(method: 'POST' | 'DELETE', body: object) {
  const { data: { session } } = await adminSupabase.auth.getSession();
  if (!session) throw new Error('Sign in again as a superadmin.');
  const result = await fetch('/api/admin-test-account', {
    method,
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await result.json().catch(() => null);
  if (!result.ok || typeof data?.id !== 'string') {
    throw new Error(typeof data?.error === 'string' ? data.error : 'Couldn’t complete the test account request.');
  }
  return data;
}

export function DeleteTestAccount({ id, label, onDeleted }: { id: string; label: string; onDeleted: () => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function remove() {
    if (pending || !window.confirm(`Permanently delete ${label}? This removes the test login, profile, sent messages, invitations it created, and home membership.`)) return;
    setPending(true);
    setError('');
    try {
      await requestTestAccount('DELETE', { id });
      onDeleted();
    } catch (error) {
      setError(friendlyError(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="stack">
      <button type="button" className="button danger small" disabled={pending} onClick={() => void remove()}>
        {pending ? 'Deleting…' : 'Delete test account'}
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

export function TestAccountForm({ onCreated }: { onCreated: () => void }) {
  const id = useId();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<{ email: string; password: string }>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setSaving(true);
    setError('');
    setCreated(undefined);
    try {
      const data = await requestTestAccount('POST', { name: fields.get('name'), email: fields.get('email'), password });
      if (typeof data.email !== 'string') throw new Error('Couldn’t create the test account.');
      setCreated({ email: data.email, password });
      form.reset();
      setPassword('');
      setShowPassword(false);
      onCreated();
    } catch (error) {
      setError(friendlyError(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="admin-create">
      <summary>Create test account</summary>
      <form className="stack admin-form" onSubmit={submit}>
        <p className="muted">Use a reserved <code>.test</code> email. The account can sign in immediately with its test password.</p>
        <div className="admin-form__grid">
          <div className="support-field">
            <label htmlFor={`${id}-name`}>Display name</label>
            <input id={`${id}-name`} className="input" name="name" required maxLength={80} />
          </div>
          <div className="support-field">
            <label htmlFor={`${id}-email`}>Test email</label>
            <input id={`${id}-email`} className="input" name="email" type="email" required maxLength={254} placeholder="alex@example.test" />
          </div>
        </div>
        <div className="support-field">
          <label htmlFor={`${id}-password`}>Test password</label>
          <div className="admin-form__actions">
            <input id={`${id}-password`} className="input admin-password" type={showPassword ? 'text' : 'password'}
              value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" required minLength={12} maxLength={72} />
            <button type="button" className="button secondary small" onClick={() => {
              const random = crypto.getRandomValues(new Uint8Array(16));
              setPassword(`${Array.from(random, (byte) => byte.toString(16).padStart(2, '0')).join('')}Aa9!`);
              setShowPassword(true);
            }}>Generate password</button>
            <button type="button" className="button secondary small" onClick={() => setShowPassword((shown) => !shown)}>{showPassword ? 'Hide password' : 'Show password'}</button>
          </div>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {created && (
          <div className="admin-created stack">
            <p role="status">Test account created for <strong>{created.email}</strong>.</p>
            <details>
              <summary>Show sign-in password</summary>
              <code>{created.password}</code>
            </details>
            <button className="button secondary small" type="button" onClick={() => setCreated(undefined)}>Clear credentials</button>
          </div>
        )}
        <button type="submit" className="button" disabled={saving}>{saving ? 'Creating…' : 'Create account'}</button>
      </form>
    </details>
  );
}

export function TestCoupleForm({ onCreated }: { onCreated: () => void }) {
  const id = useId();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const name = String(fields.get('name')).trim();
      const { error } = await adminSupabase.rpc('admin_create_test_couple', {
        p_name: name, p_first_email: fields.get('firstEmail'), p_second_email: fields.get('secondEmail'),
      });
      if (error) throw new Error(error.message);
      form.reset();
      setNotice(`${name} is ready. Both test accounts can enter the home.`);
      onCreated();
    } catch (error) {
      setError(friendlyError(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="admin-create">
      <summary>Create test couple</summary>
      <form className="stack admin-form" onSubmit={submit}>
        <p className="muted">Pair two accounts created through the test account tool. Each must be unpaired.</p>
        <div className="support-field">
          <label htmlFor={`${id}-name`}>Home name</label>
          <input id={`${id}-name`} className="input" name="name" required maxLength={80} />
        </div>
        <div className="admin-form__grid">
          <div className="support-field">
            <label htmlFor={`${id}-first`}>First test email</label>
            <input id={`${id}-first`} className="input" name="firstEmail" type="email" required maxLength={254} />
          </div>
          <div className="support-field">
            <label htmlFor={`${id}-second`}>Second test email</label>
            <input id={`${id}-second`} className="input" name="secondEmail" type="email" required maxLength={254} />
          </div>
        </div>
        {notice && <p role="status">{notice}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="button" disabled={saving}>{saving ? 'Creating…' : 'Create couple'}</button>
      </form>
    </details>
  );
}
