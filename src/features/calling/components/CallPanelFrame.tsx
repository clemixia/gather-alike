import { useEffect, type CSSProperties, type ReactNode } from 'react';
import Icon from '../../../ui/Icon';
import type { CallView } from '../vdoLayout';
import '../../../styles/hud.css';

interface CallPanelFrameProps {
  partnerName: string;
  statusText: string;
  tone: 'pending' | 'error';
  aspect: number;
  view: CallView;
  onViewChange: (view: CallView) => void;
  mediaControls: ReactNode;
  children: ReactNode;
  onEndCall: () => void;
}

const CALL_VIEWS = [
  { id: 'theater', label: 'Theater Mode', icon: 'theaterMode' },
  { id: 'fullscreen', label: 'Fullscreen', icon: 'fullscreen' },
  { id: 'default', label: 'Default Screen', icon: 'defaultScreen' },
] as const;

export default function CallPanelFrame({
  partnerName,
  statusText,
  tone,
  aspect,
  view,
  onViewChange,
  mediaControls,
  children,
  onEndCall,
}: CallPanelFrameProps) {
  useEffect(() => {
    if (view === 'default') return;
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onViewChange('default'); };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [view, onViewChange]);

  const viewClass = view === 'default' ? 'call-panel--default' : `call-panel--expanded call-panel--${view}`;
  return (
    <section className={`call-panel call-panel--active call-panel--vdo ${viewClass}`} aria-label="Call"
      style={{ '--call-media-aspect': aspect } as CSSProperties}>
      <header className="call-panel__header">
        <span className="call-panel__icon"><Icon name="phone" size={17} /></span>
        <h2 className="call-panel__name" title={partnerName}>{partnerName}</h2>
        <span className="call-panel__status" data-tone={tone} role="status">{statusText}</span>
      </header>

      {children}

      <footer className="call-panel__footer">
        {mediaControls}
        <div className="call-panel__view-modes" role="group" aria-label="Call preview size">
          {CALL_VIEWS.map(({ id, label, icon }) => (
            <button key={id} className="call-panel__control" type="button" aria-label={label} title={label}
              aria-pressed={view === id} onClick={() => onViewChange(id)}>
              <Icon name={icon} size={17} />
            </button>
          ))}
        </div>
        <button className="call-panel__end" type="button" onClick={onEndCall}>
          <Icon name="phoneEnd" size={16} />
          End call
        </button>
      </footer>
    </section>
  );
}
