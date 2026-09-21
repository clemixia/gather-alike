import { useEffect, useRef, useState } from 'react';
import type { CallState } from '../webrtc/types';
import Icon from '../../../ui/Icon';
import '../../../styles/hud.css';

interface CallPanelProps {
  callState: CallState;
  near: boolean;
  supported: boolean;
  partnerName: string;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  micEnabled: boolean;
  cameraEnabled: boolean;
  partnerSpeaking: boolean;
  localSpeaking: boolean;
  error: string | null;
  onToggleMic: () => void;
  onToggleCamera: () => void | Promise<void>;
  onEndCall: () => void;
}

function SpeakingBars({ active }: { active: boolean }) {
  if (!active) return null;

  return (
    <span className="speaking-indicator">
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
      autoPlay
      playsInline
      muted={muted}
      style={{
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        transform: mirrored ? 'scaleX(-1)' : undefined,
        display: 'block',
      }}
    />
  );
}

function CameraPreview({
  label,
  stream,
  active,
  muted,
  mirrored,
  speaking,
  fallbackIcon,
  micEnabled,
  cameraEnabled,
  supported,
  onToggleMic,
  onToggleCamera,
}: {
  label: string;
  stream: MediaStream | null;
  active: boolean;
  muted?: boolean;
  mirrored?: boolean;
  speaking: boolean;
  fallbackIcon: 'videoOff' | 'alert';
  micEnabled?: boolean;
  cameraEnabled?: boolean;
  supported: boolean;
  onToggleMic?: () => void;
  onToggleCamera?: () => void | Promise<void>;
}) {
  return (
    <div className="call-preview">
      {active && stream ? (
        <VideoView stream={stream} muted={muted} mirrored={mirrored} />
      ) : (
        <div className="call-preview__empty">
          <Icon name={fallbackIcon} size={24} />
        </div>
      )}
      <div className="call-preview__label">
        <span>{label}</span>
        {speaking && <SpeakingBars active />}
      </div>
      {onToggleMic && onToggleCamera && (
        <div className="call-preview__controls" aria-label={`${label} controls`}>
          <button
            type="button"
            className={`call-preview__control${micEnabled ? '' : ' is-off'}`}
            title={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
            aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
            aria-pressed={micEnabled}
            onClick={onToggleMic}
            disabled={!supported}
          >
            <Icon name={micEnabled ? 'mic' : 'micOff'} size={18} />
          </button>
          <button
            type="button"
            className={`call-preview__control${cameraEnabled ? '' : ' is-off'}`}
            title={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}
            aria-label={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}
            aria-pressed={cameraEnabled}
            onClick={() => void onToggleCamera()}
            disabled={!supported}
          >
            <Icon name={cameraEnabled ? 'video' : 'videoOff'} size={18} />
          </button>
        </div>
      )}
    </div>
  );
}

function useVideoTrackActive(stream: MediaStream | null) {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const track = stream?.getVideoTracks()[0];

    if (!track) {
      setActive(false);
      return;
    }

    const update = () => {
      setActive(track.readyState === 'live' && track.enabled);
    };

    update();

    track.addEventListener('mute', update);
    track.addEventListener('unmute', update);
    track.addEventListener('ended', update);

    return () => {
      track.removeEventListener('mute', update);
      track.removeEventListener('unmute', update);
      track.removeEventListener('ended', update);
    };
  }, [stream]);

  return active;
}

export default function CallPanel({
  callState,
  near,
  supported,
  partnerName,
  localStream,
  remoteStream,
  micEnabled,
  cameraEnabled,
  partnerSpeaking,
  localSpeaking,
  error,
  onToggleMic,
  onToggleCamera,
  onEndCall,
}: CallPanelProps) {
  const remoteVideoActive = useVideoTrackActive(remoteStream);
  const localVideoActive = useVideoTrackActive(localStream);

  let statusText = '';

  if (!supported) {
    statusText = 'This browser does not support calls.';
  } else if (callState === 'starting') {
    statusText = 'Preparing microphone…';
  } else if (callState === 'connecting') {
    statusText = 'Connecting…';
  } else if (callState === 'connected') {
    statusText = 'Connected';
  } else if (callState === 'error') {
    statusText = error ?? 'Call error.';
  } else if (near) {
    statusText = 'Starting proximity call…';
  } else {
    statusText = 'Call inactive';
  }

  const showRemoteVideo = callState === 'connected' && remoteVideoActive;
  const showLocalPreview = cameraEnabled && localVideoActive;

  return (
    <div className="call-panel">
      <div className="call-panel__header">
        <div className="call-panel__identity">
          <span className="call-panel__status-dot" />
          <span className="call-panel__name">{partnerName}</span>
          <SpeakingBars active={partnerSpeaking} />
        </div>
        <span className="call-panel__status">{statusText}</span>
      </div>

      <div className="call-panel__body">
        {near && callState === 'idle' && (
          <div className="call-panel__notice">
            <Icon name="presence" size={15} />
            You're near each other
          </div>
        )}

        <div className="call-panel__previews">
          <CameraPreview
            label={partnerName}
            stream={remoteStream}
            active={showRemoteVideo}
            speaking={partnerSpeaking}
            fallbackIcon={callState === 'error' ? 'alert' : 'videoOff'}
            supported={supported}
          />
          <CameraPreview
            label="You"
            stream={localStream}
            active={showLocalPreview}
            muted
            mirrored
            speaking={localSpeaking}
            fallbackIcon="videoOff"
            micEnabled={micEnabled}
            cameraEnabled={cameraEnabled}
            supported={supported}
            onToggleMic={onToggleMic}
            onToggleCamera={onToggleCamera}
          />
        </div>

        {error && (
          <p className="call-panel__error">
            <Icon name="alert" size={15} />
            {error}
          </p>
        )}

        <button className="call-panel__end" type="button" onClick={onEndCall}>
          <Icon name="close" size={16} />
          End call
        </button>
      </div>
    </div>
  );
}