import { useEffect, useState } from 'react';
import { getAndroidRelease, type AndroidRelease } from './androidRelease';

const CHECK_INTERVAL = 15 * 60_000;

export function useAndroidRelease(enabled: boolean) {
  const [release, setRelease] = useState<AndroidRelease | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let checking = false;
    let checkedAt = 0;
    const check = async () => {
      const now = Date.now();
      if (checking || document.hidden || !navigator.onLine || now - checkedAt < CHECK_INTERVAL) return;
      checking = true;
      try {
        const latest = await getAndroidRelease(controller.signal);
        if (!controller.signal.aborted) {
          setRelease(latest);
          checkedAt = Date.now();
        }
      } catch {
        // A failed check leaves the current download choice in place.
      } finally {
        checking = false;
      }
    };
    void check();
    const timer = window.setInterval(check, CHECK_INTERVAL);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
    };
  }, [enabled]);

  return enabled ? release : null;
}
