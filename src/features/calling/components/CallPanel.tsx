import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { CallState } from '../webrtc/types';
import Icon from '../../../ui/Icon';
import '../../../styles/hud.css';

interface CallPanelProps {
  callState: CallState;
  supported: boolean;
  partnerName: string;
  localName: string;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  localScreenStream: MediaStream | null;
  remoteScreenStream: MediaStream | null;
  screenShareSupported: boolean;
  screenSharePending: boolean;
  screenShareError: string | null;
  cameraEnabled: boolean;
  partnerSpeaking: boolean;
  localSpeaking: boolean;
  error: string | null;
  deviceNotice?: string;
  onRetry?: () => Promise<void>;
  onStartShare: () => Promise<void>;
  onStopShare: () => void;
  onEndCall: () => void;
}

const CALL_VIEWS = [
  { id: 'theater', label: 'Theater Mode', icon: 'theaterMode' },
  { id: 'fullscreen', label: 'Fullscreen', icon: 'fullscreen' },
  { id: 'default', label: 'Default Screen', icon: 'defaultScreen' },
] as const;

interface CallPanelFrameProps {
  partnerName: string;
  statusText: string;
  tone: 'error' | 'pending' | 'connected';
  sharing?: boolean;
  className?: string;
  children: ReactNode;
  actions: ReactNode;
  primaryAction?: ReactNode;
}

export function CallPanelFrame({
  partnerName, statusText, tone, sharing = false, className = '', children, actions, primaryAction,
}: CallPanelFrameProps) {
  const [view, setView] = useState<(typeof CALL_VIEWS)[number]['id']>('default');

  useEffect(() => {
    if (view === 'default') return;
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setView('default'); };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [view]);

  const viewClass = view === 'default' ? 'call-panel--default' : `call-panel--expanded call-panel--${view}`;

  return (
    <section className={`call-panel call-panel--active ${viewClass}${sharing ? ' call-panel--sharing' : ''} ${className}`.trim()} aria-label="Call">
      <header className="call-panel__header">
        <span className="call-panel__icon"><Icon name="phone" size={17} /></span>
        <h2 className="call-panel__name" title={partnerName}>{partnerName}</h2>
        <span className="call-panel__status" data-tone={tone} role="status">{statusText}</span>
      </header>

      <div className={`call-panel__body${sharing ? ' has-share' : ''}`}>{children}</div>

      <footer className="call-panel__footer">
        {primaryAction}
        <div className="call-panel__view-modes" role="group" aria-label="Call preview size">
          {CALL_VIEWS.map(({ id, label, icon }) => (
            <button key={id} className="call-panel__control" type="button" aria-label={label} title={label}
              aria-pressed={view === id} onClick={() => setView(id)}>
              <Icon name={icon} size={17} />
            </button>
          ))}
        </div>
        {actions}
      </footer>
    </section>
  );
}

function SpeakingBars({ active }: { active: boolean }) {
  if (!active) return null;

  return (
    <span className="speaking-indicator" role="img" aria-label="Speaking">
      <span />
      <span />
      <span />
    </span>
  );
}

function VideoView({
  stream,
  mirrored = false,
}: {
  stream: MediaStream;
  mirrored?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = stream;
    return () => { video.srcObject = null; };
  }, [stream]);

  return (
    <video
      ref={videoRef}
      className={mirrored ? 'call-preview__video is-mirrored' : 'call-preview__video'}
      autoPlay
      playsInline
      muted
    />
  );
}

function CallAudio({ stream, label }: { stream: MediaStream; label: string }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [blocked, setBlocked] = useState(false);
  const playAudio = useCallback(async () => {
    try {
      await audioRef.current?.play();
      setBlocked(false);
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'NotAllowedError') setBlocked(true);
    }
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.srcObject = stream;
    void playAudio();
    return () => { audio.srcObject = null; };
  }, [playAudio, stream]);

  return (
    <>
      <audio ref={audioRef} autoPlay aria-label={label} hidden />
      {blocked && <button className="call-panel__action" type="button"
        onClick={() => void playAudio()}>Play {label.toLowerCase()}</button>}
    </>
  );
}

export function CameraPreview({
  label,
  name,
  stream = null,
  active = false,
  local,
  speaking = false,
  showCameraStatus = true,
}: {
  label: string;
  name: string;
  stream?: MediaStream | null;
  active?: boolean;
  local?: boolean;
  speaking?: boolean;
  showCameraStatus?: boolean;
}) {
  const video = active ? stream : null;
  const initials = name.trim().split(/\s+/, 2)
    .map((part) => Array.from(part)[0] ?? '').join('').toLocaleUpperCase();
  return (
    <div className={`call-preview${local ? ' call-preview--local' : ''}${video ? ' call-preview--video' : ''}${speaking ? ' is-speaking' : ''}`}>
      {video ? (
        <VideoView stream={video} mirrored={local} />
      ) : (
        <>
          {showCameraStatus && <span className="call-preview__camera" role="img" aria-label="Camera off" title="Camera off">
            <Icon name="videoOff" size={15} />
          </span>}
          <span className={`call-preview__avatar${local ? ' is-local' : ''}`} aria-hidden="true">
            {initials || <Icon name="person" size={19} />}
          </span>
        </>
      )}
      <div className="call-preview__label">
        <span title={label}>{label}</span>
        <SpeakingBars active={speaking} />
      </div>
    </div>
  );
}

function useTrackLive(track: MediaStreamTrack | undefined) {
  const subscribe = useCallback((update: () => void) => {
    if (!track) return () => {};

    track.addEventListener('mute', update);
    track.addEventListener('unmute', update);
    track.addEventListener('ended', update);

    return () => {
      track.removeEventListener('mute', update);
      track.removeEventListener('unmute', update);
      track.removeEventListener('ended', update);
    };
  }, [track]);

  return useSyncExternalStore(subscribe, () => track?.readyState === 'live' && track.enabled);
}

function SharedScreen({ stream, label }: { stream: MediaStream; label: string }) {
  const audio = useTrackLive(stream.getAudioTracks()[0]);
  return (
    <figure className="call-share">
      <VideoView stream={stream} />
      <figcaption className="call-share__label">
        <span>{label}</span>
        <span>{audio ? 'Screen audio' : 'Video only'}</span>
      </figcaption>
    </figure>
  );
}

export default function CallPanel({
  callState,
  supported,
  partnerName,
  localName,
  localStream,
  remoteStream,
  localScreenStream,
  remoteScreenStream,
  screenShareSupported,
  screenSharePending,
  screenShareError,
  cameraEnabled,
  partnerSpeaking,
  localSpeaking,
  error,
  deviceNotice,
  onRetry,
  onStartShare,
  onStopShare,
  onEndCall,
}: CallPanelProps) {
  const remoteVideoActive = useTrackLive(remoteStream?.getVideoTracks()[0]);
  const localVideoActive = useTrackLive(localStream?.getVideoTracks()[0]);

  const tone = !supported || callState === 'error' ? 'error' : callState === 'connected' ? 'connected' : 'pending';
  const statusText = callState === 'reconnecting' ? 'Reconnecting…' :
    { error: 'Unavailable', connected: 'Connected', pending: callState === 'starting' ? 'Preparing call…' : 'Connecting…' }[tone];
  const notice = !supported ? 'This browser does not support calls.' : error ?? (tone === 'error' ? 'Call error.' : null);
  const showRemoteVideo = (callState === 'connected' || callState === 'reconnecting') && remoteVideoActive;
  const showLocalPreview = cameraEnabled && localVideoActive;
  const hasShare = Boolean(localScreenStream || remoteScreenStream);
  const shareLabel = localScreenStream ? 'Stop sharing screen' : 'Share screen';
  const shareTitle = !screenShareSupported ? 'Screen sharing is unavailable in this browser'
    : screenSharePending ? 'Choose what to share' : shareLabel;
  return (
    <CallPanelFrame partnerName={partnerName} statusText={statusText} tone={tone} sharing={hasShare} actions={(
      <>
        <button className="call-panel__control call-panel__share" type="button" aria-label={shareLabel} title={shareTitle}
          aria-pressed={Boolean(localScreenStream)} aria-busy={screenSharePending}
          disabled={!localScreenStream && (!screenShareSupported || callState !== 'connected' || screenSharePending)}
          onClick={() => { if (localScreenStream) onStopShare(); else void onStartShare(); }}>
          <Icon name={localScreenStream ? 'stopScreenShare' : 'screenShare'} size={17} />
        </button>
        <button className="call-panel__end" type="button" onClick={onEndCall}>
          <Icon name="phoneEnd" size={16} />
          End call
        </button>
      </>
    )}>
      {hasShare && (
        <div className="call-panel__shares">
          {remoteScreenStream && <SharedScreen stream={remoteScreenStream} label={`${partnerName}’s screen`} />}
          {localScreenStream && <SharedScreen stream={localScreenStream} label="Your screen" />}
        </div>
      )}
      <div className={`call-panel__previews${showRemoteVideo || showLocalPreview ? ' call-panel__previews--video' : ''}`}>
        <CameraPreview
          label={partnerName}
          name={partnerName}
          stream={remoteStream}
          active={showRemoteVideo}
          speaking={partnerSpeaking}
        />
        <CameraPreview
          label="You"
          name={localName}
          stream={localStream}
          active={showLocalPreview}
          local
          speaking={localSpeaking}
        />
      </div>

      {notice && (
        <p className="call-panel__error" role="alert">
          <Icon name="alert" size={15} />
          {notice}
        </p>
      )}
      {deviceNotice && <p className="call-panel__error" role="status"><Icon name="alert" size={15} />{deviceNotice}</p>}
      {callState === 'error' && onRetry && <button className="call-panel__action" type="button"
        onClick={() => void onRetry()}>Retry call</button>}
      {remoteStream?.getAudioTracks().length ? <CallAudio stream={remoteStream} label="Call audio" /> : null}
      {remoteScreenStream?.getAudioTracks().length ? <CallAudio stream={remoteScreenStream} label="Shared screen audio" /> : null}
      {screenShareError && <p className="call-panel__error" role="alert"><Icon name="alert" size={15} />{screenShareError}</p>}
    </CallPanelFrame>
  );
}
