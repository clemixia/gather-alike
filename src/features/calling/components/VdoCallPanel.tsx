import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../../lib/supabase';
import Icon from '../../../ui/Icon';
import { getVdoLayout, type CallView, type VdoCallStream } from '../vdoLayout';
import embedStyles from '../vdoEmbed.css?raw';
import CallPanelFrame from './CallPanelFrame';

const VDO_ORIGIN = 'https://vdo.ninja';
const VDO_BACKUP_ORIGIN = 'https://cdn-backup.vdo.ninja';
const MEDIA_ORIGINS = `${VDO_ORIGIN} ${VDO_BACKUP_ORIGIN}`;
const ROOM_VALUE = /^[a-f0-9]{32}$/;
const COMPACT_CALL = '(max-width: 680px), (max-aspect-ratio: 4/5)';

interface VdoCallPanelProps {
  coupleId: string;
  partnerName: string;
  displayName: string;
  onEndCall: () => void;
}

function meetingUrl(roomCode: string, password: string, displayName: string) {
  const url = new URL(VDO_ORIGIN);
  // VDO.Ninja reads fragment parameters without sending the password in the HTTP request.
  url.hash = new URLSearchParams({
    room: roomCode,
    password,
    label: displayName,
    webcam: '',
    autostart: '',
    screensharebutton: '',
    screensharetype: '3',
    overlaycontrols: '',
    base64css: btoa(encodeURIComponent(embedStyles)),
    hideheader: '',
    nohangupbutton: '',
    nofileshare: '',
    nowebsite: '',
    chatbutton: '0',
    showlabels: '',
    largepreview: '',
    style: '6',
    iframetarget: window.location.origin,
    nomicbutton: '',
    novideobutton: '',
    mute: '',
    videomute: '',
  }).toString();
  return url.href;
}

export default function VdoCallPanel({ coupleId, partnerName, displayName, onEndCall }: VdoCallPanelProps) {
  const [nickname] = useState(displayName);
  const [roomUrl, setRoomUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [mediaOrigin, setMediaOrigin] = useState<string | null>(null);
  const [micEnabled, setMicEnabled] = useState<boolean | null>(null);
  const [cameraEnabled, setCameraEnabled] = useState<boolean | null>(null);
  const [view, setView] = useState<CallView>('default');
  const [compact, setCompact] = useState(() => window.matchMedia(COMPACT_CALL).matches);
  const [streams, setStreams] = useState<VdoCallStream[]>([]);
  const lastLayout = useRef('');
  const { layout, aspect } = useMemo(() => getVdoLayout(view, compact, streams), [view, compact, streams]);

  useEffect(() => {
    function handleMediaMessage(event: MessageEvent) {
      const frame = frameRef.current?.contentWindow;
      if (!frame || event.source !== frame ||
        (event.origin !== VDO_ORIGIN && event.origin !== VDO_BACKUP_ORIGIN) ||
        !event.data || typeof event.data !== 'object') return;

      if (event.data.action === 'camera-share' || event.data.action === 'mic-mute-state' ||
        event.data.action === 'video-mute-state' || event.data.action === 'push-video-track' ||
        event.data.action === 'screen-share-state' || event.data.action === 'video-element-created') {
        frame.postMessage({ getDetailedState: true }, event.origin);
      }
      if (event.data.detailedState && typeof event.data.detailedState === 'object') {
        const current = Object.values<VdoCallStream>(event.data.detailedState);
        const local = current.find((stream) => stream?.localStream === true && typeof stream.audioTrack === 'boolean');
        if (!local) return;
        setMediaOrigin(event.origin);
        setStreams(current);
        setMicEnabled(local.audioTrack && typeof local.muted === 'boolean' ? !local.muted : null);
        setCameraEnabled(local.videoTrack && typeof local.videoMuted === 'boolean' ? !local.videoMuted : null);
      }
    }
    window.addEventListener('message', handleMediaMessage);
    return () => window.removeEventListener('message', handleMediaMessage);
  }, []);

  useEffect(() => {
    const query = window.matchMedia(COMPACT_CALL);
    const onChange = (event: MediaQueryListEvent) => setCompact(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const frame = frameRef.current?.contentWindow;
    if (!frame || !mediaOrigin) return;
    // Refresh when the provider adds or removes a tile without a local device event.
    const timer = window.setInterval(() => frame.postMessage({ getDetailedState: true }, mediaOrigin), 1500);
    return () => window.clearInterval(timer);
  }, [mediaOrigin]);

  useEffect(() => {
    const frame = frameRef.current?.contentWindow;
    if (!frame || !mediaOrigin) return;
    const key = `${mediaOrigin} ${JSON.stringify(layout)}`;
    if (lastLayout.current === key) return;
    lastLayout.current = key;
    frame.postMessage({ layout }, mediaOrigin);
  }, [layout, mediaOrigin]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadRoom() {
      try {
        const { data, error } = await supabase.rpc('get_vdo_call_room', { p_couple_id: coupleId })
          .abortSignal(controller.signal).single<{ room_code: string; room_password: string }>();
        if (controller.signal.aborted) return;
        if (error || typeof data?.room_code !== 'string' || typeof data.room_password !== 'string' ||
          !ROOM_VALUE.test(data.room_code) || !ROOM_VALUE.test(data.room_password)) {
          setFailed(true);
          return;
        }
        setRoomUrl(meetingUrl(data.room_code, data.room_password, nickname));
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void loadRoom();
    return () => controller.abort();
  }, [attempt, coupleId, nickname]);

  function toggleMedia(device: 'mic' | 'camera') {
    if (mediaOrigin) frameRef.current?.contentWindow?.postMessage({ [device]: 'toggle' }, mediaOrigin);
  }

  const micLabel = micEnabled ? 'Mute microphone' : 'Unmute microphone';
  const cameraLabel = cameraEnabled ? 'Turn camera off' : 'Turn camera on';
  const waitingLabel = 'Allow camera and microphone access to use these controls';

  return (
    <CallPanelFrame partnerName={partnerName} onEndCall={onEndCall} view={view} onViewChange={setView} aspect={aspect}
      tone={failed ? 'error' : 'pending'} statusText={failed ? 'Unavailable' : roomUrl ? 'VDO.Ninja' : 'Opening room…'}
      mediaControls={(
        <div className="call-panel__media-controls" role="group" aria-label="Camera and microphone">
          <button className="call-panel__control" type="button" aria-label={micLabel}
            title={micEnabled === null ? waitingLabel : micLabel} aria-pressed={micEnabled ?? false}
            disabled={micEnabled === null} onClick={() => toggleMedia('mic')}>
            <Icon name={micEnabled ? 'mic' : 'micOff'} size={17} />
          </button>
          <button className="call-panel__control" type="button" aria-label={cameraLabel}
            title={cameraEnabled === null ? waitingLabel : cameraLabel} aria-pressed={cameraEnabled ?? false}
            disabled={cameraEnabled === null} onClick={() => toggleMedia('camera')}>
            <Icon name={cameraEnabled ? 'video' : 'videoOff'} size={17} />
          </button>
        </div>
      )}>
      <div className="call-panel__body">
        {roomUrl ? (
          <iframe
            ref={frameRef}
            className="call-panel__embed"
            src={roomUrl}
            title="VDO.Ninja video call"
            allow={`clipboard-write; camera ${MEDIA_ORIGINS}; microphone ${MEDIA_ORIGINS}; display-capture ${MEDIA_ORIGINS}; fullscreen; autoplay`}
            allowFullScreen
            referrerPolicy="no-referrer"
          />
        ) : failed ? (
          <div className="call-panel__embed-message">
            <p className="call-panel__error" role="alert">Couldn’t open your call room.</p>
            <button className="call-panel__action" type="button" onClick={() => {
              setFailed(false);
              setAttempt((previous) => previous + 1);
            }}>Try again</button>
          </div>
        ) : (
          <p className="call-panel__embed-message">Preparing a room for you and your partner…</p>
        )}
      </div>
    </CallPanelFrame>
  );
}
