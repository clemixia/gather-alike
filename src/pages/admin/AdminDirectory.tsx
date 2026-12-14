import { useEffect, useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ADMIN_PATH } from '../../app/paths';
import { adminSupabase } from '../../lib/adminSupabase';
import { friendlyError } from '../../lib/errors';
import { DeleteTestAccount, TestAccountForm, TestCoupleForm } from './AdminProvisioning';

const PAGE_SIZE = 20;
const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

interface Member {
  id: string;
  email: string | null;
  display_name: string | null;
  test_account: boolean;
}

interface Account extends Member {
  provider: string | null;
  email_confirmed: boolean;
  created_at: string | null;
  last_sign_in_at: string | null;
  couple_id: string | null;
  couple_name: string | null;
}

interface Couple {
  id: string;
  name: string;
  created_at: string;
  house_id: string | null;
  members: Member[];
}

function NameForm({ row, onSaved }: { row: Account | Couple; onSaved: (name: string) => void }) {
  const id = useId();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError('');
    setNotice('');
    const name = String(new FormData(event.currentTarget).get('name')).trim();
    setSaving(true);
    try {
      const { error } = 'email' in row
        ? await adminSupabase.rpc('admin_change_display_name', { p_user_id: row.id, p_name: name })
        : await adminSupabase.rpc('admin_rename_couple', { p_couple_id: row.id, p_name: name });
      if (error) throw new Error(error.message);
      onSaved(name);
      setNotice('Name saved.');
    } catch (error) {
      setError(friendlyError(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="stack admin-rename" onSubmit={submit}>
      <div className="support-field">
        <label htmlFor={id}>{'email' in row ? 'Display name' : 'Home name'}</label>
        <div className="admin-form__actions">
          <input id={id} name="name" className="input" defaultValue={('email' in row ? row.display_name : row.name) ?? ''} required maxLength={80} />
          <button className="button secondary small" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save name'}</button>
        </div>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </form>
  );
}

function AccountRow({ row, onSaved, onDeleted }: { row: Account; onSaved: (name: string) => void; onDeleted: () => void }) {
  return (
    <details className="admin-entry">
      <summary>
        <span className="admin-entry__name"><strong>{row.display_name || 'Unnamed player'}</strong><span>{row.email || 'No email'}</span></span>
        <span className="admin-badge">{row.test_account ? 'Test account' : row.email_confirmed ? 'Confirmed' : 'Unconfirmed'}</span>
        <span>{row.couple_name || 'Unpaired'}</span>
      </summary>
      <div className="admin-entry__body stack">
        <dl className="admin-facts">
          <div><dt>Account ID</dt><dd>{row.id}</dd></div>
          <div><dt>Sign-in provider</dt><dd>{row.provider || 'Unknown'}</dd></div>
          <div><dt>Created</dt><dd>{row.created_at ? DATE.format(new Date(row.created_at)) : 'Unknown'}</dd></div>
          <div><dt>Last sign-in</dt><dd>{row.last_sign_in_at ? DATE.format(new Date(row.last_sign_in_at)) : 'None yet'}</dd></div>
        </dl>
        {row.couple_id && <Link to={`${ADMIN_PATH}?view=couples&search=${encodeURIComponent(row.couple_id)}`}>View couple</Link>}
        <NameForm row={row} onSaved={onSaved} />
        {row.test_account && <DeleteTestAccount id={row.id} label={row.email ?? row.display_name ?? 'this test account'} onDeleted={onDeleted} />}
      </div>
    </details>
  );
}

function CoupleRow({ row, onSaved }: { row: Couple; onSaved: (name: string) => void }) {
  return (
    <details className="admin-entry">
      <summary>
        <span className="admin-entry__name"><strong>{row.name}</strong><span>Created {DATE.format(new Date(row.created_at))}</span></span>
        <span className="admin-badge">{row.members.length}/2 members</span>
        <span>{row.house_id ? 'Home ready' : 'Home missing'}</span>
      </summary>
      <div className="admin-entry__body stack">
        <dl className="admin-facts">
          <div><dt>Couple ID</dt><dd>{row.id}</dd></div>
          <div><dt>House ID</dt><dd>{row.house_id ?? 'None'}</dd></div>
        </dl>
        {row.members.length > 0 && (
          <ul className="admin-members">
            {row.members.map((member) => (
              <li key={member.id}>
                <Link to={`${ADMIN_PATH}?view=accounts&search=${encodeURIComponent(member.id)}`}>
                  {member.display_name || member.email || 'View account'}
                </Link>
                {member.email && member.display_name && <span className="muted">{member.email}</span>}
                {member.test_account && <span className="admin-badge">Test account</span>}
              </li>
            ))}
          </ul>
        )}
        <NameForm row={row} onSaved={onSaved} />
      </div>
    </details>
  );
}

export default function AdminDirectory({ kind, initialSearch }: { kind: 'accounts' | 'couples'; initialSearch: string }) {
  const accounts = kind === 'accounts';
  const id = useId();
  const [search, setSearch] = useState(initialSearch);
  const [onlyTests, setOnlyTests] = useState(false);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const [result, setResult] = useState<{ key: string; rows: (Account | Couple)[]; error: boolean }>();
  const requestKey = JSON.stringify([kind, search, onlyTests, page, revision]);
  const loading = result?.key !== requestKey;
  const rows = loading ? [] : result.rows;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const params = { p_search: search, p_offset: page * PAGE_SIZE };
        const query = kind === 'accounts'
          ? adminSupabase.rpc('admin_list_accounts', { ...params, p_tests_only: onlyTests })
          : adminSupabase.rpc('admin_list_couples', params);
        const { data, error } = await query.abortSignal(controller.signal);
        if (!controller.signal.aborted) setResult({ key: requestKey, rows: data ?? [], error: Boolean(error) });
      } catch {
        if (!controller.signal.aborted) setResult({ key: requestKey, rows: [], error: true });
      }
    }
    void load();
    return () => controller.abort();
  }, [requestKey, kind, search, onlyTests, page]);

  function refresh() {
    setPage(0);
    setRevision((value) => value + 1);
  }

  function updateName(id: string, name: string) {
    setResult((current) => current && {
      ...current,
      rows: current.rows.map((row) => row.id !== id ? row : 'email' in row
        ? { ...row, display_name: name } : { ...row, name }),
    });
  }

  return (
    <section className="admin-panel stack" aria-labelledby="directory-title">
      <h2 id="directory-title">{accounts ? 'Accounts' : 'Couples'}</h2>
      {accounts ? <TestAccountForm onCreated={refresh} /> : <TestCoupleForm onCreated={refresh} />}
      <form className="admin-filters" onSubmit={(event) => {
        event.preventDefault();
        setSearch(String(new FormData(event.currentTarget).get('search')).trim());
        refresh();
      }}>
        <div className="support-field">
          <label htmlFor={id}>Search {kind}</label>
          <input className="input" id={id} type="search" name="search" defaultValue={initialSearch}
            maxLength={254} placeholder={accounts ? 'Name, email, or ID' : 'Home name, member, or ID'} />
        </div>
        <button className="button secondary" type="submit">Search</button>
        {accounts && <label className="admin-check">
          <input type="checkbox" checked={onlyTests} onChange={(event) => {
            setOnlyTests(event.target.checked);
            setPage(0);
          }} /> Test accounts only
        </label>}
      </form>
      {notice && <p role="status">{notice}</p>}
      {loading && <p role="status">Loading {kind}…</p>}
      {!loading && (result.error ? (
        <div className="stack">
          <p role="alert">Couldn’t load {kind}.</p>
          <button type="button" className="button secondary small" onClick={refresh}>Try again</button>
        </div>
      ) : rows.length === 0 && <p role="status" className="muted">No {kind} match this search.</p>)}
      {rows.slice(0, PAGE_SIZE).map((row) => 'email' in row
        ? <AccountRow key={row.id} row={row} onSaved={(name) => updateName(row.id, name)} onDeleted={() => {
          setNotice('Test account deleted.');
          refresh();
        }} />
        : <CoupleRow key={row.id} row={row} onSaved={(name) => updateName(row.id, name)} />)}
      {(page > 0 || rows.length > PAGE_SIZE) && (
        <div className="admin-pagination">
          <button className="button secondary small" type="button" disabled={!page || loading} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page + 1}</span>
          <button className="button secondary small" type="button" disabled={rows.length <= PAGE_SIZE || loading} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </section>
  );
}
