import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { PlayerPosition } from './useMultiplayer';

export interface LocalPosition {
  x: number;
  y: number;
  room: string | null;
}

interface UseProximityOptions {
  localPositionRef: MutableRefObject<LocalPosition | null>;
  remotePlayers: Map<string, PlayerPosition>;
  partnerId: string | null;
  partnerOnline: boolean;
  enabled: boolean;
}

const CONNECT_DEBOUNCE = 1000;
const DISCONNECT_GRACE = 3000;
const CHECK_INTERVAL = 400;

export function useProximity({
  localPositionRef,
  remotePlayers,
  partnerId,
  partnerOnline,
  enabled,
}: UseProximityOptions) {
  const activePartnerId = enabled && partnerOnline ? partnerId : null;
  const [near, setNear] = useState(false);
  const [previousPartnerId, setPreviousPartnerId] = useState(activePartnerId);
  if (previousPartnerId !== activePartnerId) {
    setPreviousPartnerId(activePartnerId);
    setNear(false);
  }

  const remotePlayersRef = useRef<Map<string, PlayerPosition>>(remotePlayers);

  useEffect(() => {
    remotePlayersRef.current = remotePlayers;
  }, [remotePlayers]);

  useEffect(() => {
    if (!activePartnerId) return;

    let isNear = false;
    let connectTimer: ReturnType<typeof setTimeout> | null = null;
    let disconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const clearConnectTimer = () => {
      if (connectTimer) {
        clearTimeout(connectTimer);
        connectTimer = null;
      }
    };

    const clearDisconnectTimer = () => {
      if (disconnectTimer) {
        clearTimeout(disconnectTimer);
        disconnectTimer = null;
      }
    };

    const scheduleConnect = () => {
      clearDisconnectTimer();

      if (!isNear && !connectTimer) {
        connectTimer = setTimeout(() => {
          isNear = true;
          setNear(true);
          connectTimer = null;
        }, CONNECT_DEBOUNCE);
      }
    };

    const scheduleDisconnect = () => {
      clearConnectTimer();

      if (isNear && !disconnectTimer) {
        disconnectTimer = setTimeout(() => {
          isNear = false;
          setNear(false);
          disconnectTimer = null;
        }, DISCONNECT_GRACE);
      }
    };

    const check = () => {
      const local = localPositionRef.current;
      const remote = remotePlayersRef.current.get(activePartnerId);

      if (!local || !remote || !local.room || !remote.room) {
        scheduleDisconnect();
        return;
      }

      // Debounce transient room transitions before starting or ending a call.
      if (local.room === remote.room) {
        scheduleConnect();
      } else {
        scheduleDisconnect();
      }
    };

    const interval = setInterval(check, CHECK_INTERVAL);
    check();

    return () => {
      clearInterval(interval);
      clearConnectTimer();
      clearDisconnectTimer();
    };
  }, [activePartnerId, localPositionRef]);

  return near;
}