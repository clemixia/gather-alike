import { useId, useState, type FormEvent } from 'react';
import Icon from '../../../ui/Icon';
import { GOOGLE_MEET_ORIGIN, parseMeetCode } from '../googleMeet';
import { useGoogleMeet } from '../hooks/useGoogleMeet';
import { CallPanelFrame, CameraPreview } from './CallPanel';

interface Props {
  coupleId: string;
  partnerName: string;
  localName: string;
  nearby: boolean;
  onDismiss: () => void;
}

export default function GoogleMeetCallPanel({ coupleId, partnerName, localName, nearby, onDismiss }: Props) {
  const { code, ready, loadFailed, refresh, save } = useGoogleMeet(coupleId);
  const [editing, setEditing] = useState(false);
  const [openedCode, setOpenedCode] = useState<string | null>(null);
  const showSetup = ready && (editing || !code);
  const statusText = loadFailed ? 'Link unavailable'
    : !ready ? 'Loading link…'
    : showSetup ? 'Link setup'
    : nearby ? 'Ready to join' : 'Link saved';

  return (
    <CallPanelFrame
      partnerName={nearby ? partnerName : 'Google Meet'}
      statusText={statusText}
      tone={loadFailed ? 'error' : ready && !showSetup ? 'connected' : 'pending'}
      className="call-panel--meet"
      primaryAction={nearby && code && !showSetup && !loadFailed && (
        <a className="call-panel__meet-join" href={`${GOOGLE_MEET_ORIGIN}/${code}`}
          target="_blank" rel="noopener noreferrer" onClick={() => setOpenedCode(code)}>
          <Icon name="video" size={17} />
          Join Google Meet
        </a>
      )}
      actions={(
        <button className="call-panel__end" type="button" onClick={onDismiss}>
          <Icon name="close" size={16} />
          Dismiss
        </button>
      )}
    >
      {loadFailed ? (
        <div className="call-panel__meet-details">
          <p className="call-panel__error" role="alert">
            <Icon name="alert" size={15} /> Couldn’t load your home’s Google Meet link.
          </p>
          <button className="call-panel__action" type="button" onClick={() => void refresh()}>Try again</button>
        </div>
      ) : showSetup ? (
        <MeetLinkForm key={code ?? 'new'} code={code} onSave={save}
          onSaved={() => { setEditing(false); setOpenedCode(null); }}
          onCancel={code ? () => setEditing(false) : undefined} />
      ) : code && (
        <>
          {nearby && <div className="call-panel__previews">
            <CameraPreview label={partnerName} name={partnerName} showCameraStatus={false} />
            <CameraPreview label="You" name={localName} local showCameraStatus={false} />
          </div>}
          <div className="call-panel__meet-details">
            <p>{nearby
              ? openedCode === code
                ? 'Return to Google Meet to join or leave the call.'
                : 'Google Meet opens in a new tab or app and handles your microphone and camera.'
              : 'This link is shared with your partner and appears when you come within call range.'}</p>
            <button className="call-panel__action" type="button" onClick={() => setEditing(true)}>Change link</button>
          </div>
        </>
      )}
    </CallPanelFrame>
  );
}

function MeetLinkForm({
  code, onSave, onSaved, onCancel,
}: {
  code: string | null;
  onSave: (code: string) => Promise<string | null>;
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const inputId = useId();
  const [input, setInput] = useState(code ? `${GOOGLE_MEET_ORIGIN}/${code}` : '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const nextCode = parseMeetCode(input);
    if (!nextCode) {
      setError('Enter a Google Meet link or meeting code.');
      return;
    }
    setSaving(true);
    setError(null);
    const failure = await onSave(nextCode);
    setSaving(false);
    if (failure) setError(failure);
    else onSaved();
  }

  return (
    <form className="call-panel__meet-details" onSubmit={(event) => void submit(event)}>
      <p>In <a href={GOOGLE_MEET_ORIGIN} target="_blank" rel="noopener noreferrer">Google Meet</a>, choose
        {' '}<strong>New meeting → Create a meeting for later</strong>. Paste the link here to share it with your partner.</p>
      <label htmlFor={inputId}>Google Meet link</label>
      <input id={inputId} type="text" value={input} inputMode="url" autoCapitalize="none"
        spellCheck={false} maxLength={500} placeholder="https://meet.google.com/…"
        onChange={(event) => setInput(event.target.value)} />
      {error && <p className="call-panel__error" role="alert">{error}</p>}
      <div className="call-panel__meet-form-actions">
        <button className="call-panel__action" type="submit" disabled={saving || !input.trim()}>
          {saving ? 'Saving…' : 'Save link'}
        </button>
        {onCancel && <button className="call-panel__action" type="button" disabled={saving} onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
