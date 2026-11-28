import { useEffect, useRef, useState } from 'react';
import { PLAYER_STATUSES, STATUS_ART, type PlayerStatus, type PresenceStatus } from '../../game/world/playerStatus';
import StatusIcon from './StatusIcon';

interface Props {
  status: PresenceStatus;
  canSleep: boolean;
  disabled: boolean;
  onOpen: () => void;
  onSelect: (status: PlayerStatus) => void;
}

export default function StatusPicker({ status, canSleep, disabled, onOpen, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !pickerRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <div className="status-picker" ref={pickerRef}>
      <button ref={buttonRef} className="hud-btn" type="button" title="Change status"
        aria-label={'Change status, ' + STATUS_ART[status].label} aria-expanded={open}
        aria-controls="home-status-options" disabled={disabled} onClick={() => { if (!open) onOpen(); setOpen(!open); }}>
        <StatusIcon status={status} />
      </button>
      {open && (
        <div id="home-status-options" className="status-picker__options hud-card" role="group" aria-label="Choose status">
          {PLAYER_STATUSES.map((option) => (
            <button key={option} className="status-picker__option" type="button"
              aria-pressed={option === status || (option === 'online' && status === 'away')}
              disabled={option === 'sleeping' && !canSleep}
              title={option === 'sleeping' && !canSleep ? 'Move onto a bed, chair, or sofa to sleep.' : undefined}
              onClick={() => { setOpen(false); onSelect(option); }}>
              <StatusIcon status={option} />
              <span>{STATUS_ART[option].label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
