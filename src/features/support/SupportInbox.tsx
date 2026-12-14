import { useEffect, useId, useState } from 'react';
import { adminSupabase } from '../../lib/adminSupabase';
import { SUPPORT_BUCKET, SUPPORT_KINDS, SUPPORT_STATUSES, type SupportKind, type SupportStatus, type SupportSubmission } from './support';
import '../../styles/support.css';

const PER_PAGE = 20;
const DATES = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function SubmissionDetails({ submission, onStatusChange }: {
  submission: SupportSubmission;
  onStatusChange: (status: SupportStatus) => void;
}) {
  const statusId = useId();
  const [saving, setSaving] = useState(false);
  const [imageLoading, setImageLoading] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [imageError, setImageError] = useState('');
  const [notice, setNotice] = useState('');
  const [statusError, setStatusError] = useState('');

  async function changeStatus(status: SupportStatus) {
    setSaving(true);
    setNotice('');
    setStatusError('');
    try {
      const { data, error } = await adminSupabase.from('support_submissions')
        .update({ status }).eq('id', submission.id).select('status').single();
      if (error || !data) throw new Error('Status update failed');
      setNotice('Status saved.');
      onStatusChange(status);
    } catch {
      setStatusError('Couldn’t update the status. Please try again.');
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
        <span className="support-status" data-status={submission.status}>{SUPPORT_STATUSES[submission.status]}</span>
        <time className="muted" dateTime={submission.created_at}>{DATES.format(new Date(submission.created_at))}</time>
      </summary>
      <div className="support-entry__body stack">
        <p className="support-message">{submission.message}</p>
        {submission.expected && <div><strong>Expected result</strong><p className="support-message">{submission.expected}</p></div>}
        {submission.steps && <div><strong>Steps to reproduce</strong><p className="support-message">{submission.steps}</p></div>}
        {submission.app_version && <p className="muted">App v{submission.app_version}</p>}
        {submission.browser && <p className="muted">{submission.browser}</p>}
        {submission.attachment_path && (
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
          <div className="support-field">
            <label htmlFor={statusId}>Status</label>
            <select id={statusId} className="input" value={submission.status} disabled={saving}
              onChange={(event) => void changeStatus(event.target.value as SupportStatus)}>
              {Object.entries(SUPPORT_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          {submission.email && <a className="button secondary small" href={`mailto:${encodeURIComponent(submission.email).replace('%40', '@')}`}>Reply by email</a>}
        </div>
        {notice && <p role="status">{notice}</p>}
        {statusError && <p className="error" role="alert">{statusError}</p>}
        <small className="muted support-reference">Reference {submission.id}</small>
      </div>
    </details>
  );
}

export default function SupportInbox() {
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
        let query = adminSupabase.from('support_submissions').select('*');
        if (kind) query = query.eq('kind', kind);
        if (status) query = query.eq('status', status);
        const { data, error } = await query.order('created_at', { ascending: false }).order('id', { ascending: false })
          .range(page * PER_PAGE, (page + 1) * PER_PAGE).abortSignal(controller.signal);
        if (!controller.signal.aborted) setResult({ key, rows: data ?? [], error: Boolean(error) });
      } catch {
        if (!controller.signal.aborted) setResult({ key, rows: [], error: true });
      }
    }
    void load();
    return () => controller.abort();
  }, [key, kind, status, page]);

  return (
    <section className="support-inbox stack" aria-labelledby="support-inbox-title">
      <h2 id="support-inbox-title">Support inbox</h2>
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
            {Object.entries(SUPPORT_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <button className="button secondary small" type="button" disabled={loading} onClick={() => {
          setPage(0);
          setRequest((current) => current + 1);
        }}>Refresh</button>
      </div>
      {loading && <p role="status">Loading submissions…</p>}
      {!loading && (result.error ? (
        <p role="alert">Couldn’t load the support inbox. Try refreshing.</p>
      ) : rows.length === 0 && <p role="status" className="muted">No submissions match these filters.</p>)}
      {rows.slice(0, PER_PAGE).map((entry) => (
        <SubmissionDetails key={entry.id} submission={entry} onStatusChange={(next) => {
          if (status && status !== next) setRequest((current) => current + 1);
          else setResult((current) => current && {
            ...current,
            rows: current.rows.map((row) => row.id === entry.id ? { ...row, status: next } : row),
          });
        }} />
      ))}
      {(page > 0 || rows.length > PER_PAGE) && (
        <div className="support-inbox__pagination">
          <button type="button" className="button secondary small" disabled={loading || !page}
            onClick={() => setPage((current) => current - 1)}>Previous</button>
          <span>Page {page + 1}</span>
          <button type="button" className="button secondary small" disabled={loading || rows.length <= PER_PAGE}
            onClick={() => setPage((current) => current + 1)}>Next</button>
        </div>
      )}
    </section>
  );
}
