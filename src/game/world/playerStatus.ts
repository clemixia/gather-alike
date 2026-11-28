export const PLAYER_STATUSES = ['online', 'busy', 'offline', 'gaming', 'sleeping'] as const;

export type PlayerStatus = typeof PLAYER_STATUSES[number];
export type PresenceStatus = PlayerStatus | 'away';
export type CallAnswer = 'accepted' | 'declined' | null;

const DOT = 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20Z';

export const STATUS_ART: Record<PresenceStatus, { label: string; color: string; path: string; filled?: boolean }> = {
  online: { label: 'Online', color: '#22c55e', path: DOT, filled: true },
  offline: { label: 'Offline', color: '#92929a', path: DOT, filled: true },
  away: { label: 'Away', color: '#f3bd5d', path: DOT, filled: true },
  busy: {
    label: 'Busy', color: '#ff515b',
    path: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20ZM8 12h8',
  },
  gaming: {
    label: 'Gaming', color: '#c279ff',
    path: 'M7 5h10c2.5 0 3.6 2.3 4.1 4.7l1 5.5c.5 2.8-1.8 4.1-3.6 2.3L16 15H8l-2.5 2.5c-1.8 1.8-4.1.5-3.6-2.3l1-5.5C3.4 7.3 4.5 5 7 5ZM7 8v5m-2.5-2.5h5m6.5-1v.1m3 2v.1',
  },
  sleeping: {
    label: 'Sleeping', color: '#5ca9ff',
    path: 'M21.5 14.2A9.5 9.5 0 0 1 9.8 2.5a9.8 9.8 0 1 0 11.7 11.7Z',
  },
};

export function needsCallAnswer(status: PresenceStatus) {
  return status === 'busy' || status === 'gaming';
}

export function allowsProximityCall(status: PresenceStatus, answer: CallAnswer) {
  if (answer === 'declined') return false;
  return status === 'online' || status === 'away' || (needsCallAnswer(status) && answer === 'accepted');
}
