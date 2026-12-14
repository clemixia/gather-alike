import { STATUS_ART, type PresenceStatus } from '../../game/world/playerStatus';

export default function StatusIcon({ status, size = 18 }: { status: PresenceStatus; size?: number }) {
  const { path, filled } = STATUS_ART[status];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" data-presence={status} aria-hidden="true" focusable="false">
      <path d={path} fill={filled ? 'currentColor' : 'none'} stroke={filled ? 'none' : 'currentColor'}
        strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
