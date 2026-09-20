import type { CallState } from '../webrtc/types';
import Icon from '../../../ui/Icon';
import '../../../styles/hud.css';

interface MediaControlsProps {
  supported: boolean;
  callState: CallState;
  micEnabled: boolean;
  cameraEnabled: boolean;
  onToggleMic: () => void;
  onToggleCamera: () => void;
}

export default function MediaControls({
  supported,
  callState,
  micEnabled,
  cameraEnabled,
  onToggleMic,
  onToggleCamera,
}: MediaControlsProps) {
  const callLabel =
    callState === 'connected'
      ? 'In call'
      : callState === 'connecting'
        ? 'Connecting…'
        : callState === 'starting'
          ? 'Starting…'
          : callState === 'error'
            ? 'Call error'
            : 'Media';

  return (
    <div className="hud-media hud-cluster" role="toolbar" aria-label="Media">
      <span className="hud-media__label">{callLabel}</span>

      <button
        type="button"
        className={`hud-btn ${micEnabled ? '' : 'is-off'}`}
        title={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
        aria-pressed={micEnabled}
        onClick={onToggleMic}
        disabled={!supported}
      >
        <Icon name={micEnabled ? 'mic' : 'micOff'} size={18} />
      </button>

      <button
        type="button"
        className={`hud-btn ${cameraEnabled ? '' : 'is-off'}`}
        title={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}
        aria-pressed={cameraEnabled}
        onClick={onToggleCamera}
        disabled={!supported}
      >
        <Icon name={cameraEnabled ? 'video' : 'videoOff'} size={18} />
      </button>
    </div>
  );
}
