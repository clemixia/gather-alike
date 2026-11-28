import { useEffect, useState } from 'react';

const STORAGE_PREFIX = 'our-tiny-home:dark-rooms:';

function readDarkRooms(houseId: string | null): ReadonlySet<string> {
  if (houseId) {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_PREFIX + houseId) ?? 'null');
      if (Array.isArray(saved)) return new Set(saved.filter((room) => typeof room === 'string'));
    } catch {
      // Lights start on if stored settings are unavailable.
    }
  }
  return new Set();
}

export function useRoomLights(houseId: string | null) {
  const [settings, setSettings] = useState(() => ({ houseId, darkRooms: readDarkRooms(houseId) }));
  if (settings.houseId !== houseId) {
    setSettings({ houseId, darkRooms: readDarkRooms(houseId) });
  }

  useEffect(() => {
    if (!settings.houseId) return;
    try {
      const key = STORAGE_PREFIX + settings.houseId;
      if (settings.darkRooms.size > 0) localStorage.setItem(key, JSON.stringify([...settings.darkRooms]));
      else localStorage.removeItem(key);
    } catch {
      // The in-memory switch still works if local storage is unavailable.
    }
  }, [settings]);

  function toggleRoomLight(roomId: string) {
    setSettings((previous) => {
      const darkRooms = new Set(previous.darkRooms);
      if (!darkRooms.delete(roomId)) darkRooms.add(roomId);
      return { ...previous, darkRooms };
    });
  }

  return { darkRooms: settings.darkRooms, toggleRoomLight };
}
