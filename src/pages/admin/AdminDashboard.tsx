import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ADMIN_PATH } from '../../app/paths';
import SupportInbox, { SupportAudit } from '../../features/support/SupportInbox';
import { SUPPORT_ACTIVITY_LABELS } from '../../features/support/support';
import { adminSupabase } from '../../lib/adminSupabase';
import Icon, { type IconName } from '../../ui/Icon';
import AdminDirectory from './AdminDirectory';

const VIEWS = [
  { id: 'overview', label: 'Overview', icon: 'map' },
  { id: 'accounts', label: 'Accounts', icon: 'key' },
  { id: 'couples', label: 'Couples', icon: 'heart' },
  { id: 'support', label: 'Support inbox', icon: 'message' },
  { id: 'recycle-bin', label: 'Recycle bin', icon: 'trash' },
  { id: 'audit', label: 'Audit', icon: 'checkDouble' },
] as const;

const ACTIVITY_LABELS = {
  test_account_created: 'Test account created',
  test_couple_created: 'Test couple created',
  display_name_updated: 'Display name updated',
  couple_renamed: 'Home renamed',
  ...SUPPORT_ACTIVITY_LABELS,
};

const TIME = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

interface Overview {
  accounts: number;
  couples: number;
  open_support: number;
  test_accounts: number;
  activity: { id: number; action: keyof typeof ACTIVITY_LABELS; label: string; created_at: string }[];
}

function AdminOverview() {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; overview: Overview | null }>();
  const loading = result?.attempt !== attempt;
  const overview = loading ? null : result.overview;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const { data, error } = await adminSupabase.rpc('admin_overview').abortSignal(controller.signal);
        if (!controller.signal.aborted) setResult({ attempt, overview: error ? null : data });
      } catch {
        if (!controller.signal.aborted) setResult({ attempt, overview: null });
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  const stats: { label: string; value: number | undefined; view: string; icon: IconName }[] = [
    { label: 'Accounts', value: overview?.accounts, view: 'accounts', icon: 'key' },
    { label: 'Couples', value: overview?.couples, view: 'couples', icon: 'heart' },
    { label: 'Open support', value: overview?.open_support, view: 'support', icon: 'message' },
  ];

  return (
    <div className="stack-lg">
      <h2>Overview</h2>
      <div className="admin-stats">
        {stats.map(({ label, value, view, icon }) => (
          <Link className="admin-stat" key={view} to={`${ADMIN_PATH}?view=${view}`}>
            <span className="admin-stat__label"><Icon name={icon} size={19} />{label}</span>
            <strong>{value === undefined ? '—' : value.toLocaleString()}</strong>
            {view === 'accounts' && overview && <small className="muted">{overview.test_accounts.toLocaleString()} test accounts</small>}
          </Link>
        ))}
      </div>
      {loading && <p role="status">Loading overview…</p>}
      {!loading && !overview && <section className="admin-panel stack">
        <p role="alert">Couldn’t load the dashboard overview. Check that the admin dashboard migration has been applied.</p>
        <button type="button" className="button secondary small" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
      </section>}
      {overview && (
        <section className="admin-panel stack" aria-labelledby="admin-activity-title">
          <h3 id="admin-activity-title">Recent admin activity</h3>
          {overview.activity.length === 0 && <p className="muted">No admin changes recorded yet.</p>}
          {overview.activity.length > 0 && <ul className="admin-activity">
            {overview.activity.map((event) => (
              <li key={event.id}>
                <div><strong>{event.label}</strong><p className="muted">{ACTIVITY_LABELS[event.action]}</p></div>
                <time dateTime={event.created_at} className="muted">{TIME.format(new Date(event.created_at))}</time>
              </li>
            ))}
          </ul>}
        </section>
      )}
    </div>
  );
}

export default function AdminDashboard() {
  const [params] = useSearchParams();
  const view = VIEWS.find(({ id }) => id === params.get('view'))?.id ?? 'overview';
  const search = params.get('search')?.slice(0, 254) ?? '';

  return (
    <div className="admin-layout">
      <nav className="admin-nav" aria-label="Dashboard">
        {VIEWS.map(({ id, label, icon }) => (
          <Link key={id} to={id === 'overview' ? ADMIN_PATH : `${ADMIN_PATH}?view=${id}`} aria-current={view === id ? 'page' : undefined}>
            <Icon name={icon} size={19} />{label}
          </Link>
        ))}
      </nav>
      <div className="admin-content">
        {view === 'overview' && <AdminOverview />}
        {(view === 'accounts' || view === 'couples') && <AdminDirectory key={JSON.stringify([view, search])} kind={view} initialSearch={search} />}
        {(view === 'support' || view === 'recycle-bin') && (
          <div className="admin-panel"><SupportInbox key={view} trash={view === 'recycle-bin'} /></div>
        )}
        {view === 'audit' && <div className="admin-panel"><SupportAudit /></div>}
      </div>
    </div>
  );
}
