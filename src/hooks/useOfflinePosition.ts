import { useState } from 'react';
import type { Position } from '../game/world/callRange';

function readPosition(key: string | null): Position | null {
  if (!key) return null;
  try {
    const position = JSON.parse(localStorage.getItem(key) ?? 'null') as Position | null;
    return position && Number.isFinite(position.x) && Number.isFinite(position.y) ? position : null;
  } catch {
    return null;
  }
}

export function useOfflinePosition(houseId: string | null, userId: string | null) {
  const key = houseId && userId ? `our-tiny-home:offline:${houseId}:${userId}` : null;
  const [saved, setSaved] = useState(() => ({ key, position: readPosition(key) }));
  if (key !== saved.key) setSaved({ key, position: readPosition(key) });

  function setOfflinePosition(position: Position | null) {
    setSaved({ key, position });
    if (!key) return;
    try {
      if (position) localStorage.setItem(key, JSON.stringify(position));
      else localStorage.removeItem(key);
    } catch {
      // The in-game position is still available in this session.
    }
  }

  return { offlinePosition: saved.position, setOfflinePosition };
}
