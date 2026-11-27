import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../../lib/supabase';
import type { AvatarConfig } from '../../../game/types';

export interface PlayerPosition {
  userId: string;
  x: number;
  y: number;
  room: string | null;
  direction: 'up' | 'down' | 'left' | 'right' | 'idle';
  avatar?: AvatarConfig;
}

export function useMultiplayer(
  coupleId: string | null,
  userId: string | null,
  partnerId: string | null
) {
  const channelRef = useRef<RealtimeChannel | null>(null);
  const [remotePlayers, setRemotePlayers] = useState<Map<string, PlayerPosition>>(new Map());
  const [partnerOnline, setPartnerOnline] = useState(false);

  // Store the latest position so we can send it when the channel subscribes
  const latestPositionRef = useRef<Omit<PlayerPosition, 'userId'> | null>(null);
  const channelStateRef = useRef<'not_joined' | 'joined'>('not_joined');

  const sendFnRef = useRef<(pos: Omit<PlayerPosition, 'userId'>) => void>(() => {});
  const sendAvatarFnRef = useRef<(avatar: AvatarConfig) => void>(() => {});

  useEffect(() => {
    if (!coupleId || !userId || !supabase) return;

    function positionsFromPresence(state: Record<string, Array<Record<string, unknown>>>) {
      const positions = new Map<string, PlayerPosition>();
      Object.entries(state).forEach(([presenceKey, metas]) => {
        if (presenceKey === userId) return;
        const meta = metas[metas.length - 1];
        if (!meta || typeof meta.x !== 'number' || typeof meta.y !== 'number') return;

        positions.set(presenceKey, {
          userId: presenceKey,
          x: meta.x,
          y: meta.y,
          room: typeof meta.room === 'string' ? meta.room : null,
          direction:
            meta.direction === 'up' ||
            meta.direction === 'down' ||
            meta.direction === 'left' ||
            meta.direction === 'right'
              ? meta.direction
              : 'idle',
          avatar: meta.avatar as AvatarConfig | undefined,
        });
      });
      return positions;
    }

    const channelName = `couple:${coupleId}`;

    const channel = supabase.channel(channelName, {
      config: {
        broadcast: { self: false, ack: false },
        presence: { key: userId },
      },
    });

    channel.on('broadcast', { event: 'position' }, ({ payload }) => {
      const pos = payload as PlayerPosition;
      if (pos.userId && pos.userId !== userId) {
        setPartnerOnline(true);
        setRemotePlayers((prev) => new Map(prev).set(pos.userId, pos));
      }
    });

    const syncPresenceStatus = () => {
      const state = channel.presenceState();
      const otherKeys = Object.keys(state).filter((key) => key !== userId);
      setPartnerOnline(partnerId ? Boolean(state[partnerId]) : otherKeys.length > 0);
      return state;
    };

    const syncPresencePositions = () => {
      const state = syncPresenceStatus() as Record<string, Array<Record<string, unknown>>>;
      const positions = positionsFromPresence(state);
      setRemotePlayers((prev) => {
        const next = new Map(prev);
        // Presence stores the join-time position. Broadcasts carry live room changes.
        positions.forEach((position, key) => {
          if (!next.has(key)) next.set(key, position);
        });
        return next;
      });
    };

    channel.on('presence', { event: 'join' }, () => {
      syncPresencePositions();

      // A partner who was already online may have broadcast before this client
      // joined. Re-send our latest position so the new client can render us
      // without waiting for movement.
      if (latestPositionRef.current && channelStateRef.current === 'joined') {
        channel.send({
          type: 'broadcast',
          event: 'position',
          payload: { ...latestPositionRef.current, userId },
        });
      }
    });

    channel.on('presence', { event: 'leave' }, () => {
      syncPresencePositions();
      const state = channel.presenceState();
      const otherKeys = Object.keys(state).filter((key) => key !== userId);
      if (otherKeys.length === 0) {
        setRemotePlayers(new Map());
      }
    });

    channel.on('presence', { event: 'sync' }, () => {
      syncPresencePositions();
    });

    const presencePoll = window.setInterval(syncPresenceStatus, 2000);

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        channelStateRef.current = 'joined';
        const trackPromise = channel.track({
          user_id: userId,
          online_at: new Date().toISOString(),
          ...(latestPositionRef.current ?? {}),
        });
        void trackPromise.then(syncPresenceStatus);

        // Send the latest known position immediately so the partner sees us
        if (latestPositionRef.current) {
          channel.send({
            type: 'broadcast',
            event: 'position',
            payload: { ...latestPositionRef.current, userId },
          });
        }
      }
    });

    sendFnRef.current = (pos) => {
      latestPositionRef.current = pos;
      if (channelStateRef.current !== 'joined') return;
      channel.send({
        type: 'broadcast',
        event: 'position',
        payload: { ...pos, userId },
      });
    };

    sendAvatarFnRef.current = (avatar) => {
      if (channelStateRef.current !== 'joined') return;
      channel.send({
        type: 'broadcast',
        event: 'avatar_update',
        payload: { userId, avatar },
      });
    };

    channelRef.current = channel;

    return () => {
      if (channelStateRef.current === 'joined') {
        void channel.untrack();
      }
      if (supabase) {
        supabase.removeChannel(channel);
      }
      window.clearInterval(presencePoll);
      channelRef.current = null;
      channelStateRef.current = 'not_joined';
      latestPositionRef.current = null;
      setRemotePlayers(new Map());
      setPartnerOnline(false);
    };
  }, [coupleId, userId, partnerId]);

  const sendPosition = useCallback((pos: Omit<PlayerPosition, 'userId'>) => {
    sendFnRef.current(pos);
  }, []);

  const sendAvatarUpdate = useCallback((avatar: AvatarConfig) => {
    sendAvatarFnRef.current(avatar);
  }, []);

  return {
    remotePlayers,
    partnerOnline,
    sendPosition,
    sendAvatarUpdate,
  };
}