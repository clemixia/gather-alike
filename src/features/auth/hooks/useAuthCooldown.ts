import { useCallback, useEffect, useState } from 'react';

export function useAuthCooldown(readRetryAt: () => number) {
  const [retryAt, setRetryAt] = useState(readRetryAt);
  const [now, setNow] = useState(Date.now);
  const secondsLeft = Math.max(0, Math.ceil((retryAt - now) / 1000));
  const coolingDown = secondsLeft > 0;

  const syncCooldown = useCallback(() => {
    setRetryAt(readRetryAt());
    setNow(Date.now());
  }, [readRetryAt]);

  useEffect(() => {
    window.addEventListener('storage', syncCooldown);
    window.addEventListener('focus', syncCooldown);
    return () => {
      window.removeEventListener('storage', syncCooldown);
      window.removeEventListener('focus', syncCooldown);
    };
  }, [syncCooldown]);

  useEffect(() => {
    if (!coolingDown) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [coolingDown]);

  return { secondsLeft, syncCooldown };
}
