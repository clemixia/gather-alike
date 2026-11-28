import { STATUS_ART, type PresenceStatus } from '../../game/world/playerStatus';

export default function StatusIcon({ status, size = 18 }: { status: PresenceStatus; size?: number }) {
  const { color, path, filled } = STATUS_ART[status];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={path} fill={filled ? color : 'none'} stroke={filled ? 'none' : color}
        strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
