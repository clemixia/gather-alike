import { useSyncExternalStore } from 'react';

const COARSE_POINTER = '(pointer: coarse)';

function hasTouchControls() {
  const { maxTouchPoints, platform, userAgent } = navigator;
  if (!maxTouchPoints) return false;

  // iPadOS can advertise itself as a desktop Mac, including in Split View.
  return /Android|iPhone|iPad|iPod/i.test(userAgent) ||
    (maxTouchPoints > 1 && /Mac/i.test(platform)) || window.matchMedia(COARSE_POINTER).matches;
}

function subscribe(onChange: () => void) {
  const query = window.matchMedia(COARSE_POINTER);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

export function useTouchControls() {
  return useSyncExternalStore(subscribe, hasTouchControls, () => false);
}
