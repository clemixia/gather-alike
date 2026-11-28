import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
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
  cameraEnabled: boolean;
  partnerSpeaking: boolean;
  localSpeaking: boolean;
  error: string | null;
  onEndCall: () => void;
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
  muted = false,
  mirrored = false,
}: {
  stream: MediaStream | null;
  muted?: boolean;
  mirrored?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  if (!stream) return null;

  return (
    <video
      ref={videoRef}
      className={mirrored ? 'call-preview__video is-mirrored' : 'call-preview__video'}
      autoPlay
      playsInline
      muted={muted}
    />
  );
}

function CameraPreview({
  label,
  name,
  stream,
  active,
  muted,
  mirrored,
  speaking,
}: {
  label: string;
  name: string;
  stream: MediaStream | null;
  active: boolean;
  muted?: boolean;
  mirrored?: boolean;
  speaking: boolean;
}) {
  const video = active ? stream : null;
  const initials = name.trim().split(/\s+/, 2)
    .map((part) => Array.from(part)[0] ?? '').join('').toLocaleUpperCase();
  return (
    <div className={`call-preview${video ? ' call-preview--video' : ''}${speaking ? ' is-speaking' : ''}`}>
      {video ? (
        <VideoView stream={video} muted={muted} mirrored={mirrored} />
      ) : (
        <>
          <span className="call-preview__camera" role="img" aria-label="Camera off" title="Camera off">
            <Icon name="videoOff" size={15} />
          </span>
          <span className={`call-preview__avatar${mirrored ? ' is-local' : ''}`} aria-hidden="true">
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

function useVideoTrackActive(stream: MediaStream | null) {
  const track = stream?.getVideoTracks()[0];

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

export default function CallPanel({
  callState,
  supported,
  partnerName,
  localName,
  localStream,
  remoteStream,
  cameraEnabled,
  partnerSpeaking,
  localSpeaking,
  error,
  onEndCall,
}: CallPanelProps) {
  const remoteVideoActive = useVideoTrackActive(remoteStream);
  const localVideoActive = useVideoTrackActive(localStream);

  const tone = !supported || callState === 'error' ? 'error' : callState === 'connected' ? 'connected' : 'pending';
  const statusText = { error: 'Unavailable', connected: 'Connected', pending: 'Connecting…' }[tone];
  const notice = !supported ? 'This browser does not support calls.' : error ?? (tone === 'error' ? 'Call error.' : null);
  const showRemoteVideo = callState === 'connected' && remoteVideoActive;
  const showLocalPreview = cameraEnabled && localVideoActive;

  return (
    <section className="call-panel call-panel--active" aria-label="Call">
      <header className="call-panel__header">
        <span className="call-panel__icon"><Icon name="phone" size={17} /></span>
        <h2 className="call-panel__name" title={partnerName}>{partnerName}</h2>
        <span className="call-panel__status" data-tone={tone} role="status">{statusText}</span>
      </header>

      <div className="call-panel__body">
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
            muted
            mirrored
            speaking={localSpeaking}
          />
        </div>

        {notice && (
          <p className="call-panel__error" role="alert">
            <Icon name="alert" size={15} />
            {notice}
          </p>
        )}
      </div>

      <footer className="call-panel__footer">
        <button className="call-panel__end" type="button" onClick={onEndCall}>
          <Icon name="phoneEnd" size={16} />
          End call
        </button>
      </footer>
    </section>
  );
}
