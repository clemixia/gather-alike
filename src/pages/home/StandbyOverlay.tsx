import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { HomePalette } from '../../lib/homePalette';
import StatusIcon from './StatusIcon';

interface Props {
  status: 'offline' | 'sleeping';
  caller?: string;
  ready: boolean;
  palette: HomePalette;
  onReturn: () => void;
  onStay: () => void;
}

export default function StandbyOverlay({ status, caller, ready, palette, onReturn, onStay }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => { dialogRef.current?.focus(); }, []);

  return createPortal(
    <div className="status-standby" data-home-palette={palette} ref={dialogRef} role="dialog" aria-modal="true"
      aria-labelledby="status-standby-title" tabIndex={-1}>
      <div className="status-standby__controls hud-card">
        <StatusIcon status={status} size={25} />
        <h2 id="status-standby-title">{status === 'offline' ? 'Offline' : 'Are you awake?'}</h2>
        {caller && <p className="status-standby__caller" role="status">{caller} is calling</p>}
        {status === 'offline' ? (
          <button className="status-action status-action--primary" type="button" disabled={!ready} onClick={onReturn}>Enter Home</button>
        ) : (
          <div className="status-actions">
            <button className="status-action status-action--primary" type="button" disabled={!ready} onClick={onReturn}>Yes</button>
            <button className="status-action" type="button" onClick={onStay}>No</button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
