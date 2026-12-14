import { useEffect, useId, useState } from 'react';
import { adminSupabase } from '../../lib/adminSupabase';
import { SUPPORT_ACTIVITY_LABELS, SUPPORT_BUCKET, SUPPORT_KINDS, SUPPORT_STATUSES, type SupportKind, type SupportStatus, type SupportSubmission } from './support';
import '../../styles/support.css';

const PER_PAGE = 20;
const DATES = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
type SubmissionAction = SupportStatus | 'delete' | 'restore' | 'purge';
const INBOX_NOTICES = {
  delete: 'Submission moved to the recycle bin.',
  resolved: 'Submission resolved and moved to the recycle bin.',
  restore: 'Submission restored to the inbox.',
  purge: 'Submission permanently deleted. Its audit history was kept.',
};

function SubmissionDetails({ submission, onChange }: {
  submission: SupportSubmission;
  onChange: (action: SubmissionAction) => void;
}) {
  const statusId = useId();
  const [saving, setSaving] = useState(false);
  const [imageLoading, setImageLoading] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [imageError, setImageError] = useState('');
  const [notice, setNotice] = useState('');
  const [statusError, setStatusError] = useState('');
  const [purgePending, setPurgePending] = useState(Boolean(submission.purge_started_at));

  async function change(action: SubmissionAction) {
    if (saving) return;
    if (action === 'purge' && !purgePending && !window.confirm(
      'Permanently delete this submission and its screenshot? The audit history will be kept.',
    )) return;

    setSaving(true);
    setNotice('');
    setStatusError('');
    try {
      if (action === 'purge') {
        const { data: { session } } = await adminSupabase.auth.getSession();
        if (!session) throw new Error('Sign in again as a superadmin.');
        const response = await fetch('/api/admin-support-purge', {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: submission.id }),
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || result?.id !== submission.id) {
          if (result?.purgePending === true) setPurgePending(true);
          throw new Error(typeof result?.error === 'string' ? result.error : 'Couldn’t permanently delete the submission.');
        }
      } else if (action === 'delete' || action === 'restore') {
        const { error } = await adminSupabase.rpc('admin_move_support_submission', { p_id: submission.id, p_action: action });
        if (error) throw error;
      } else {
        const { error } = await adminSupabase.from('support_submissions')
          .update({ status: action }).eq('id', submission.id).select('status').single();
        if (error) throw error;
        if (action !== 'resolved') setNotice('Status saved.');
      }
      onChange(action);
    } catch (error) {
      setStatusError(error instanceof Error ? error.message : 'Couldn’t update the submission. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function viewImage() {
    if (!submission.attachment_path) return;
    setImageLoading(true);
    setImageUrl('');
    setImageError('');
    try {
      const { data, error } = await adminSupabase.storage.from(SUPPORT_BUCKET)
        .createSignedUrl(submission.attachment_path, 60);
      if (error || !data) throw new Error('Screenshot unavailable');
      setImageUrl(data.signedUrl);
    } catch {
      setImageError('Couldn’t open the screenshot. Please try again.');
    } finally {
      setImageLoading(false);
    }
  }

  return (
    <details className="support-entry">
      <summary>
        <span className="support-entry__name">{submission.name}</span>
        <span className="muted">{SUPPORT_KINDS[submission.kind]}{submission.rating && ` · ${submission.rating}/5`}</span>
        <span className="support-status" data-status={submission.status}>
          {submission.trashed_at && submission.status !== 'resolved' ? 'Deleted' : SUPPORT_STATUSES[submission.status]}
        </span>
        <time className="muted" dateTime={submission.trashed_at ?? submission.created_at}>
          {DATES.format(new Date(submission.trashed_at ?? submission.created_at))}
        </time>
      </summary>
      <div className="support-entry__body stack">
        <p className="support-message">{submission.message}</p>
        {submission.expected && <div><strong>Expected result</strong><p className="support-message">{submission.expected}</p></div>}
        {submission.steps && <div><strong>Steps to reproduce</strong><p className="support-message">{submission.steps}</p></div>}
        {submission.app_version && <p className="muted">App v{submission.app_version}</p>}
        {submission.browser && <p className="muted">{submission.browser}</p>}
        {submission.attachment_path && !purgePending && (
          <div className="stack support-attachment">
            <button type="button" className="button secondary small" onClick={() => void viewImage()} disabled={imageLoading}>
              {imageLoading ? 'Opening…' : imageUrl ? 'Reload screenshot' : 'View screenshot'}
            </button>
            {imageUrl && <img src={imageUrl} alt="Screenshot attached to the submission" referrerPolicy="no-referrer" onError={() => {
              setImageUrl('');
              setImageError('Couldn’t open the screenshot. Please try again.');
            }} />}
            {imageError && <p className="error" role="alert">{imageError}</p>}
          </div>
        )}
        <div className="support-entry__actions">
          {submission.trashed_at ? (
            <>
              {!purgePending && <button type="button" className="button secondary small" disabled={saving} onClick={() => void change('restore')}>
                Restore to inbox
              </button>}
              <button type="button" className="button danger small" disabled={saving} onClick={() => void change('purge')}>
                {purgePending ? 'Retry permanent delete' : 'Permanently delete'}
              </button>
            </>
          ) : (
            <>
              <div className="support-field">
                <label htmlFor={statusId}>Status</label>
                <select id={statusId} className="input" value={submission.status} disabled={saving}
                  onChange={(event) => void change(event.target.value as SupportStatus)}>
                  {Object.entries(SUPPORT_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              {submission.email && <a className="button secondary small" href={`mailto:${encodeURIComponent(submission.email).replace('%40', '@')}`}>Reply by email</a>}
              <button type="button" className="button danger small" disabled={saving} onClick={() => void change('delete')}>Delete submission</button>
            </>
          )}
        </div>
        {purgePending && <p className="muted">Permanent deletion started. Retry to finish removing this submission.</p>}
        {notice && <p role="status">{notice}</p>}
        {statusError && <p className="error" role="alert">{statusError}</p>}
        <small className="muted support-reference">Reference {submission.id}</small>
      </div>
    </details>
  );
}

function Pagination({ page, setPage, hasNext, loading }: {
  page: number;
  setPage: (page: number) => void;
  hasNext: boolean;
  loading: boolean;
}) {
  if (page === 0 && !hasNext) return null;
  return (
    <div className="support-inbox__pagination">
      <button type="button" className="button secondary small" disabled={loading || page === 0} onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page + 1}</span>
      <button type="button" className="button secondary small" disabled={loading || !hasNext} onClick={() => setPage(page + 1)}>Next</button>
    </div>
  );
}

function SubmissionList({ trash, setNotice }: { trash: boolean; setNotice: (notice: string) => void }) {
  const id = useId();
  const [kind, setKind] = useState<SupportKind | ''>('');
  const [status, setStatus] = useState<SupportStatus | ''>('');
  const [page, setPage] = useState(0);
  const [request, setRequest] = useState(0);
  const [result, setResult] = useState<{ key: string; rows: SupportSubmission[]; error: boolean }>();
  const key = `${kind}:${status}:${page}:${request}`;
  const loading = result?.key !== key;
  const rows = loading ? [] : result.rows;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const submissions = adminSupabase.from('support_submissions').select('*');
        let query = trash ? submissions.not('trashed_at', 'is', null) : submissions.is('trashed_at', null);
        if (kind) query = query.eq('kind', kind);
        if (status) query = query.eq('status', status);
        const { data, error } = await query.order(trash ? 'trashed_at' : 'created_at', { ascending: false }).order('id', { ascending: false })
          .range(page * PER_PAGE, (page + 1) * PER_PAGE).abortSignal(controller.signal);
        if (!controller.signal.aborted) setResult({ key, rows: data ?? [], error: Boolean(error) });
      } catch {
        if (!controller.signal.aborted) setResult({ key, rows: [], error: true });
      }
    }
    void load();
    return () => controller.abort();
  }, [key, kind, status, page, trash]);

  return (
    <>
      <div className="support-inbox__filters">
        <div className="support-field">
          <label htmlFor={`${id}-type`}>Type</label>
          <select id={`${id}-type`} className="input" value={kind} onChange={(event) => {
            setKind(event.target.value as SupportKind | '');
            setPage(0);
          }}>
            <option value="">All types</option>
            {Object.entries(SUPPORT_KINDS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="support-field">
          <label htmlFor={`${id}-status`}>Status</label>
          <select id={`${id}-status`} className="input" value={status} onChange={(event) => {
            setStatus(event.target.value as SupportStatus | '');
            setPage(0);
          }}>
            <option value="">All statuses</option>
            {Object.entries(SUPPORT_STATUSES).filter(([value]) => trash || value !== 'resolved')
              .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <button className="button secondary small" type="button" disabled={loading} onClick={() => {
          setPage(0);
          setRequest((current) => current + 1);
        }}>Refresh</button>
      </div>
      {loading && <p role="status">Loading submissions…</p>}
      {!loading && (result.error ? (
        <p role="alert">Couldn’t load the submissions. Try refreshing.</p>
      ) : rows.length === 0 && <p role="status" className="muted">{trash && !kind && !status ? 'The recycle bin is empty.' : 'No submissions match these filters.'}</p>)}
      {rows.slice(0, PER_PAGE).map((entry) => (
        <SubmissionDetails key={entry.id} submission={entry} onChange={(action) => {
          if (action === 'delete' || action === 'resolved' || action === 'restore' || action === 'purge') {
            setNotice(INBOX_NOTICES[action]);
            if (page > 0 && rows.length === 1) setPage((current) => current - 1);
            setRequest((current) => current + 1);
          } else if (status && status !== action) setRequest((current) => current + 1);
          else setResult((current) => current && {
            ...current,
            rows: current.rows.map((row) => row.id === entry.id ? { ...row, status: action } : row),
          });
        }} />
      ))}
      <Pagination page={page} setPage={setPage} hasNext={rows.length > PER_PAGE} loading={loading} />
    </>
  );
}

type AuditEvent = {
  id: number;
  action: keyof typeof SUPPORT_ACTIVITY_LABELS;
  label: string;
  target_id: string;
  actor_email: string | null;
  created_at: string;
};

function SupportAudit() {
  const [page, setPage] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ page: number; attempt: number; rows: AuditEvent[]; error: boolean }>();
  const loading = result?.page !== page || result?.attempt !== attempt;
  const rows = loading ? [] : result.rows;

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const { data, error } = await adminSupabase.rpc('admin_list_support_audit', { p_offset: page * PER_PAGE }).abortSignal(controller.signal);
        if (!controller.signal.aborted) setResult({ page, attempt, rows: data ?? [], error: Boolean(error) });
      } catch {
        if (!controller.signal.aborted) setResult({ page, attempt, rows: [], error: true });
      }
    })();
    return () => controller.abort();
  }, [page, attempt]);

  return (
    <>
      <button type="button" className="button secondary small" disabled={loading} onClick={() => setAttempt((current) => current + 1)}>Refresh audit</button>
      {loading && <p role="status">Loading audit…</p>}
      {!loading && (result.error ? <p role="alert">Couldn’t load the audit. Try refreshing.</p>
        : rows.length === 0 && <p className="muted">No support changes recorded yet.</p>)}
      <ul className="admin-activity support-audit">
        {rows.slice(0, PER_PAGE).map((event) => (
          <li key={event.id}>
            <div>
              <strong>{event.label}</strong>
              <p>{SUPPORT_ACTIVITY_LABELS[event.action]}</p>
              <small className="muted support-reference">Reference {event.target_id}</small>
            </div>
            <div className="muted">
              <time dateTime={event.created_at}>{DATES.format(new Date(event.created_at))}</time>
              <p>{event.actor_email ?? 'Former admin'}</p>
            </div>
          </li>
        ))}
      </ul>
      <Pagination page={page} setPage={setPage} hasNext={rows.length > PER_PAGE} loading={loading} />
    </>
  );
}

const SUPPORT_VIEWS = { inbox: 'Inbox', trash: 'Recycle bin', audit: 'Audit' } as const;

export default function SupportInbox() {
  const [view, setView] = useState<keyof typeof SUPPORT_VIEWS>('inbox');
  const [notice, setNotice] = useState('');

  return (
    <section className="support-inbox stack" aria-labelledby="support-inbox-title">
      <h2 id="support-inbox-title">Support inbox</h2>
      <div className="support-inbox__views" role="group" aria-label="Support views">
        {Object.entries(SUPPORT_VIEWS).map(([value, label]) => (
          <button key={value} type="button" className="button secondary small" aria-pressed={view === value} onClick={() => {
            setView(value as keyof typeof SUPPORT_VIEWS);
            setNotice('');
          }}>{label}</button>
        ))}
      </div>
      {notice && <p role="status">{notice}</p>}
      {view === 'audit' ? <SupportAudit /> : <SubmissionList key={view} trash={view === 'trash'} setNotice={setNotice} />}
    </section>
  );
}
