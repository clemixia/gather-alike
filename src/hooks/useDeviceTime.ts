import { useEffect, useState } from 'react';
import { getTimeOfDay } from '../game/world/timeOfDay';

function readDeviceTime() {
  const now = new Date();
  return {
    label: now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
    value: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    phase: getTimeOfDay(now),
  };
}

export function useDeviceTime() {
  const [clock, setClock] = useState(readDeviceTime);

  useEffect(() => {
    const refresh = () => {
      const next = readDeviceTime();
      setClock((previous) => previous.value === next.value && previous.label === next.label ? previous : next);
    };
    const timer = window.setInterval(refresh, 1000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  return clock;
}
