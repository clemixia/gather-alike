import { useId, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import Icon, { type IconName } from './Icon';
import '../styles/hud.css';

const PANEL_MARGIN = 16;

interface Position {
  left: number;
  top: number;
}

interface Props {
  id?: string;
  className: string;
  positionKey: string;
  icon?: IconName;
  title: ReactNode;
  detail?: ReactNode;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}

function readPosition(key: string): Position | null {
  try {
    const saved = localStorage.getItem(key);
    const position = saved ? JSON.parse(saved) as Position : null;
    if (position && Number.isFinite(position.left) && Number.isFinite(position.top)) return position;
  } catch {
    // A panel can still open without local storage.
  }
  return null;
}

function clampPosition(panel: HTMLElement, { left, top }: Position): Position {
  return {
    left: Math.min(Math.max(PANEL_MARGIN, left), Math.max(PANEL_MARGIN, window.innerWidth - panel.offsetWidth - PANEL_MARGIN)),
    top: Math.min(Math.max(PANEL_MARGIN, top), Math.max(PANEL_MARGIN, window.innerHeight - panel.offsetHeight - PANEL_MARGIN)),
  };
}

export default function FloatingPanel({ id, className, positionKey, icon, title, detail, closeLabel, onClose, children }: Props) {
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const dragRef = useRef<{ pointerId: number; x: number; y: number; position?: Position } | null>(null);
  const [position, setPosition] = useState(() => readPosition(positionKey));
  const [dragging, setDragging] = useState(false);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const fitPanel = () => setPosition((saved) => saved ? clampPosition(panel, saved) : null);
    fitPanel();
    window.addEventListener('resize', fitPanel);
    return () => window.removeEventListener('resize', fitPanel);
  }, []);

  function startDrag(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0 || (event.target as Element).closest('button') || dragRef.current) return;
    const panel = panelRef.current;
    if (!panel) return;
    const bounds = panel.getBoundingClientRect();
    dragRef.current = { pointerId: event.pointerId, x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    event.preventDefault();
  }

  function dragPanel(event: PointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    const panel = panelRef.current;
    if (!panel || drag?.pointerId !== event.pointerId) return;
    drag.position = clampPosition(panel, { left: event.clientX - drag.x, top: event.clientY - drag.y });
    setPosition(drag.position);
  }

  function finishDrag(event: PointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (!drag.position) return;
    try {
      localStorage.setItem(positionKey, JSON.stringify(drag.position));
    } catch {
      // Keep the panel in place for this session if storage is unavailable.
    }
  }

  return (
    <section
      id={id}
      ref={panelRef}
      className={`floating-panel ${className}${dragging ? ' is-dragging' : ''}`}
      aria-labelledby={titleId}
      style={position ? { ...position, right: 'auto', bottom: 'auto' } : undefined}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        onClose();
      }}
    >
      <header className="floating-panel__header" onPointerDown={startDrag} onPointerMove={dragPanel}
        onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}>
        {icon && <span className="floating-panel__icon"><Icon name={icon} size={20} /></span>}
        <div className="floating-panel__title">
          <h2 id={titleId}>{title}</h2>
          {detail && <div className="floating-panel__detail">{detail}</div>}
        </div>
        <button className="floating-panel__close" type="button" onClick={onClose} aria-label={closeLabel}>
          <Icon name="close" size={15} />
        </button>
      </header>
      {children}
    </section>
  );
}
