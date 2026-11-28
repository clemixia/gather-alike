import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../../lib/supabase';
import { needsCallAnswer, STATUS_ART, type CallAnswer, type PlayerStatus, type PresenceStatus } from '../../../game/world/playerStatus';

const AWAY_TIMEOUT_MS = 60_000;

interface PlayerPresence {
  status: PresenceStatus;
  answer: CallAnswer;
}

const OFFLINE: PlayerPresence = { status: 'offline', answer: null };

export function usePresence(
  coupleId: string | null,
  userId: string | null,
  partnerId: string | null,
  selectedStatus: PlayerStatus,
  answer: CallAnswer,
) {
  const [partner, setPartner] = useState<PlayerPresence>(OFFLINE);
  const [away, setAway] = useState(false);
  const localStatus: PresenceStatus = selectedStatus === 'online' && away ? 'away' : selectedStatus;
  const localAnswer = needsCallAnswer(localStatus) ? answer : null;
  const channelRef = useRef<RealtimeChannel | null>(null);
  const joinedRef = useRef(false);
  const lastActivityRef = useRef(0);
  const presenceRef = useRef<PlayerPresence>({ status: localStatus, answer: localAnswer });

  const markActive = useCallback(() => {
    lastActivityRef.current = Date.now();
    setAway(false);
  }, []);

  const publish = useCallback((channel: RealtimeChannel) => {
    if (presenceRef.current.status === 'offline') void channel.untrack();
    else void channel.track({ user_id: userId, ...presenceRef.current });
  }, [userId]);

  useEffect(() => {
    presenceRef.current = { status: localStatus, answer: localAnswer };
    if (channelRef.current && joinedRef.current) publish(channelRef.current);
  }, [localStatus, localAnswer, publish]);

  useEffect(() => {
    if (!coupleId || !userId || !partnerId) return;

    const partnerKey = partnerId;
    const channel = supabase.channel(`presence:${coupleId}`, {
      config: { presence: { key: userId } },
    });
    channelRef.current = channel;
    function sync() {
      if (channelRef.current !== channel) return;
      const state = channel.presenceState<Partial<PlayerPresence>>();
      const presence = state[partnerKey]?.at(-1);
      const status = presence?.status && Object.hasOwn(STATUS_ART, presence.status)
        ? presence.status
        : presence ? 'online' : 'offline';
      const answer = needsCallAnswer(status) && (presence?.answer === 'accepted' || presence?.answer === 'declined')
        ? presence.answer : null;
      setPartner((previous) => previous.status === status && previous.answer === answer ? previous : { status, answer });
    }
    channel.on('presence', { event: 'sync' }, sync)
      .on('presence', { event: 'join' }, sync)
      .on('presence', { event: 'leave' }, sync)
      .subscribe((status) => {
        if (channelRef.current !== channel) return;
        joinedRef.current = status === 'SUBSCRIBED';
        if (joinedRef.current) {
          publish(channel);
          sync();
        } else {
          setPartner(OFFLINE);
        }
      });

    return () => {
      channelRef.current = null;
      joinedRef.current = false;
      void channel.untrack();
      void supabase.removeChannel(channel);
      setPartner(OFFLINE);
    };
  }, [coupleId, userId, partnerId, publish]);

  useEffect(() => {
    if (selectedStatus !== 'online') return;
    lastActivityRef.current = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - lastActivityRef.current > AWAY_TIMEOUT_MS) setAway(true);
    }, 5000);
    return () => clearInterval(timer);
  }, [selectedStatus]);

  return { partnerStatus: partner.status, partnerAnswer: partner.answer, localStatus, markActive };
}
