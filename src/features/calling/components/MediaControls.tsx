import Icon from '../../../ui/Icon';
import '../../../styles/hud.css';

interface MediaControlsProps {
  supported: boolean;
  micEnabled: boolean;
  cameraEnabled: boolean;
  onToggleMic: () => void;
  onToggleCamera: () => void;
}

export default function MediaControls({
  supported,
  micEnabled,
  cameraEnabled,
  onToggleMic,
  onToggleCamera,
}: MediaControlsProps) {
  const micLabel = micEnabled ? 'Mute microphone' : 'Unmute microphone';
  const cameraLabel = cameraEnabled ? 'Turn camera off' : 'Turn camera on';

  return (
    <div className="hud-media" role="group" aria-label="Media">
      <button
        type="button"
        className={`hud-btn ${micEnabled ? '' : 'is-off'}`}
        title={micLabel}
        aria-label={micLabel}
        aria-pressed={micEnabled}
        onClick={onToggleMic}
        disabled={!supported}
      >
        <Icon name={micEnabled ? 'mic' : 'micOff'} size={18} />
      </button>

      <button
        type="button"
        className={`hud-btn ${cameraEnabled ? '' : 'is-off'}`}
        title={cameraLabel}
        aria-label={cameraLabel}
        aria-pressed={cameraEnabled}
        onClick={onToggleCamera}
        disabled={!supported}
      >
        <Icon name={cameraEnabled ? 'video' : 'videoOff'} size={18} />
      </button>
    </div>
  );
}
