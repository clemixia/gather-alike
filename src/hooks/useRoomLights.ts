import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

interface RoomLight {
  room_id: string;
  is_on: boolean;
  revision: number;
}

interface LightSettings {
  houseId: string | null;
  status: 'loading' | 'ready' | 'unavailable';
  rooms: ReadonlyMap<string, RoomLight>;
  pending: ReadonlyMap<string, boolean>;
  failedRoom: string | null;
}

function initialSettings(houseId: string | null): LightSettings {
  return { houseId, status: 'loading', rooms: new Map(), pending: new Map(), failedRoom: null };
}

function mergeRoomLights(current: ReadonlyMap<string, RoomLight>, incoming: readonly RoomLight[]) {
  let next: Map<string, RoomLight> | undefined;
  for (const room of incoming) {
    const saved = (next ?? current).get(room.room_id);
    // Reconnect snapshots, Realtime events, and write responses can arrive out of order.
    if (!saved || Number(room.revision) > Number(saved.revision)) {
      (next ??= new Map(current)).set(room.room_id, room);
    }
  }
  return next ?? current;
}

let nextChannelId = 0;

export function useRoomLights(houseId: string | null) {
  const [settings, setSettings] = useState(() => initialSettings(houseId));
  const connectionRef = useRef<{ houseId: string; save: (roomId: string, isOn: boolean) => Promise<void> } | null>(null);
  if (settings.houseId !== houseId) setSettings(initialSettings(houseId));

  useEffect(() => {
    if (!houseId) return;
    let active = true;
    const pending = new Map<string, boolean>();
    const update = (apply: (current: LightSettings) => LightSettings) => {
      if (active) setSettings((current) => current.houseId === houseId ? apply(current) : current);
    };

    async function refresh() {
      try {
        const { data, error } = await supabase.from('room_lights').select('room_id, is_on, revision').eq('house_id', houseId);
        if (error) throw error;
        update((current) => ({ ...current, status: 'ready', rooms: mergeRoomLights(current.rooms, data) }));
      } catch (error) {
        if (!active) return;
        console.error('Failed to load shared room lights:', error);
        update((current) => current.status === 'ready' ? current : { ...current, status: 'unavailable' });
      }
    }

    async function save(roomId: string, isOn: boolean) {
      if (pending.has(roomId)) return;
      pending.set(roomId, isOn);
      const started = new Map(pending);
      update((current) => ({
        ...current,
        pending: started,
        failedRoom: current.failedRoom === roomId ? null : current.failedRoom,
      }));

      let saved: RoomLight | null = null;
      try {
        const { data, error } = await supabase.rpc('set_room_light', {
          p_house_id: houseId,
          p_room_id: roomId,
          p_is_on: isOn,
        }).single<RoomLight>();
        if (error) throw error;
        saved = data;
      } catch (error) {
        if (active) console.error('Failed to save room light:', error);
      }

      pending.delete(roomId);
      const finished = new Map(pending);
      update((current) => ({
        ...current,
        pending: finished,
        rooms: saved ? mergeRoomLights(current.rooms, [saved]) : current.rooms,
        failedRoom: saved ? current.failedRoom : roomId,
      }));
      if (!saved && active) void refresh();
    }

    connectionRef.current = { houseId, save };
    const channel = supabase.channel(`room-lights:${houseId}:${++nextChannelId}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'room_lights', filter: `house_id=eq.${houseId}`,
      }, (payload) => {
        if (payload.eventType !== 'DELETE') {
          update((current) => ({ ...current, rooms: mergeRoomLights(current.rooms, [payload.new as RoomLight]) }));
        }
      })
      .subscribe((status) => {
        if (active && status === 'SUBSCRIBED') void refresh();
      });
    void refresh();
    window.addEventListener('online', refresh);

    return () => {
      active = false;
      connectionRef.current = null;
      window.removeEventListener('online', refresh);
      void supabase.removeChannel(channel);
    };
  }, [houseId]);

  const { rooms, pending, status, failedRoom } = settings;
  const darkRooms = useMemo(() => {
    const dark = new Set<string>();
    for (const room of rooms.values()) if (!room.is_on) dark.add(room.room_id);
    for (const [roomId, isOn] of pending) {
      if (isOn) dark.delete(roomId);
      else dark.add(roomId);
    }
    return dark;
  }, [rooms, pending]);

  function setRoomLight(roomId: string, isOn: boolean) {
    const connection = connectionRef.current;
    if (status === 'ready' && connection && connection.houseId === houseId) void connection.save(roomId, isOn);
  }

  return { darkRooms, status, pending, failedRoom, setRoomLight };
}
