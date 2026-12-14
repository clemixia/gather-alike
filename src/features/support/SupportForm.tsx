import { useId, useRef, useState, type FormEvent } from 'react';
import { SUPPORT_IMAGE_LIMIT, SUPPORT_IMAGE_TYPES, type SupportKind } from './support';
import '../../styles/support.css';

const MESSAGE_LABEL = { feedback: 'Suggestion', help: 'How can we help?', report: 'What happened?' };
const ACTION_LABEL = { feedback: 'Send feedback', help: 'Send help request', report: 'Send report' };
const RATINGS = ['Very dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very satisfied'];

function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('The image couldn’t be read. Select it again.'));
    reader.readAsDataURL(file);
  });
}

export default function SupportForm({ kind }: { kind: SupportKind }) {
  const id = useId();
  const requestId = useRef<string | null>(null);
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reference, setReference] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;

    const fields = new FormData(event.currentTarget);
    const file = fields.get('attachment');
    const image = file instanceof File && file.name ? file : null;
    if (image && (!SUPPORT_IMAGE_TYPES.includes(image.type) || image.size === 0 || image.size > SUPPORT_IMAGE_LIMIT)) {
      setError('Attach a PNG, JPEG, or WebP image up to 2 MB.');
      return;
    }

    sending.current = true;
    setBusy(true);
    setError('');
    try {
      requestId.current ??= crypto.randomUUID();
      const response = await fetch('/api/support-submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: requestId.current,
          kind,
          name: fields.get('name'),
          email: fields.get('email'),
          message: fields.get('message'),
          rating: kind === 'feedback' ? Number(fields.get('rating')) : null,
          expected: fields.get('expected'),
          steps: fields.get('steps'),
          appVersion: kind === 'report' ? __APP_VERSION__ : null,
          attachment: image ? { base64: await readImage(image) } : null,
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.id !== requestId.current) {
        setError(typeof result?.error === 'string' ? result.error : 'We couldn’t send your submission. Please try again.');
        return;
      }
      setReference(result.id);
    } catch {
      setError('We couldn’t send your submission. Check your connection and try again.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  if (reference) {
    return (
      <div className="support-confirmation stack">
        <p role="status"><strong>Thanks, we received your submission.</strong> <span className="support-reference">Reference {reference}</span></p>
        <button className="button secondary small" type="button" onClick={() => {
          requestId.current = null;
          setReference('');
        }}>Send another</button>
      </div>
    );
  }

  return (
    <form className="support-form" onSubmit={submit}>
      <fieldset disabled={busy} className="support-form__fields">
        <div className="support-field">
          <label htmlFor={`${id}-name`}>Name</label>
          <input id={`${id}-name`} name="name" className="input" autoComplete="name" maxLength={100} required />
        </div>
        {kind !== 'feedback' && (
          <div className="support-field">
            <label htmlFor={`${id}-email`}>Email {kind === 'report' && <span className="muted">(optional)</span>}</label>
            <input id={`${id}-email`} name="email" className="input" type="email" autoComplete="email" maxLength={254} required={kind === 'help'} />
          </div>
        )}
        {kind === 'feedback' && (
          <fieldset className="support-rating">
            <legend>How satisfied are you with Our Tiny Home?</legend>
            <div className="support-rating__choices">
              {RATINGS.map((label, index) => (
                <label key={label}>
                  <input type="radio" name="rating" value={index + 1} required />
                  <span aria-hidden="true">{index + 1}</span>
                  <small>{label}</small>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="support-field">
          <label htmlFor={`${id}-message`}>{MESSAGE_LABEL[kind]}</label>
          <textarea id={`${id}-message`} name="message" className="input" rows={4} maxLength={3000} required />
        </div>
        {kind === 'report' && (
          <>
            <div className="support-field">
              <label htmlFor={`${id}-expected`}>What did you expect? <span className="muted">(optional)</span></label>
              <textarea id={`${id}-expected`} name="expected" className="input" rows={2} maxLength={1000} />
            </div>
            <div className="support-field">
              <label htmlFor={`${id}-steps`}>Steps to reproduce <span className="muted">(optional)</span></label>
              <textarea id={`${id}-steps`} name="steps" className="input" rows={3} maxLength={1000} />
            </div>
          </>
        )}
        <div className="support-field">
          <label htmlFor={`${id}-attachment`}>Screenshot <span className="muted">(optional)</span></label>
          <input id={`${id}-attachment`} name="attachment" type="file" accept={SUPPORT_IMAGE_TYPES.join(',')} aria-describedby={`${id}-formats`} />
          <small id={`${id}-formats`} className="muted">PNG, JPEG, or WebP up to 2 MB.</small>
        </div>
      </fieldset>
      {error && <p role="alert" className="error">{error}</p>}
      <button className="button" type="submit" disabled={busy}>{busy ? 'Sending…' : ACTION_LABEL[kind]}</button>
    </form>
  );
}
