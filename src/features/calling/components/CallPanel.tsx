import { useEffect, useState, type ReactNode } from 'react';
import Icon from '../../../ui/Icon';
import '../../../styles/hud.css';

const CALL_VIEWS = [
  { id: 'theater', label: 'Theater Mode', icon: 'theaterMode' },
  { id: 'fullscreen', label: 'Fullscreen', icon: 'fullscreen' },
  { id: 'default', label: 'Default Screen', icon: 'defaultScreen' },
] as const;

interface CallPanelFrameProps {
  partnerName: string;
  statusText: string;
  tone: 'error' | 'pending' | 'connected';
  className?: string;
  children: ReactNode;
  actions: ReactNode;
  primaryAction?: ReactNode;
}

export function CallPanelFrame({
  partnerName, statusText, tone, className = '', children, actions, primaryAction,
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
    <section className={`call-panel call-panel--active ${viewClass} ${className}`.trim()} aria-label="Call">
      <header className="call-panel__header">
        <span className="call-panel__icon"><Icon name="phone" size={17} /></span>
        <h2 className="call-panel__name" title={partnerName}>{partnerName}</h2>
        <span className="call-panel__status" data-tone={tone} role="status">{statusText}</span>
      </header>

      <div className="call-panel__body">{children}</div>

      <footer className="call-panel__footer">
        {primaryAction}
        <div className="call-panel__view-modes" role="group" aria-label="Call panel size">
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

export function CallParticipant({
  label, name, local = false,
}: {
  label: string;
  name: string;
  local?: boolean;
}) {
  const initials = name.trim().split(/\s+/, 2)
    .map((part) => Array.from(part)[0] ?? '').join('').toLocaleUpperCase();

  return (
    <div className={`call-preview${local ? ' call-preview--local' : ''}`}>
      <span className={`call-preview__avatar${local ? ' is-local' : ''}`} aria-hidden="true">
        {initials || <Icon name="person" size={19} />}
      </span>
      <div className="call-preview__label">
        <span title={label}>{label}</span>
      </div>
    </div>
  );
}
