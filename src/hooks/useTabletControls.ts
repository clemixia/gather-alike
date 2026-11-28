import { useSyncExternalStore } from 'react';

const TABLET_VIEWPORT = '(min-width: 600px) and (min-height: 600px)';
const COARSE_POINTER = '(pointer: coarse)';
const QUERIES = [TABLET_VIEWPORT, COARSE_POINTER];

function detectsTablet() {
  const { maxTouchPoints, platform, userAgent } = navigator;
  if (!maxTouchPoints) return false;

  // iPadOS can advertise itself as a desktop Mac, including in Split View.
  if (/iPad/i.test(userAgent) || (maxTouchPoints > 1 && /Mac/i.test(platform))) return true;
  if (/Android/i.test(userAgent) && !/Mobile/i.test(userAgent)) return true;
  if (/iPhone|iPod/i.test(userAgent)) return false;

  return QUERIES.every((query) => window.matchMedia(query).matches);
}

function subscribe(onChange: () => void) {
  const queries = QUERIES.map((query) => window.matchMedia(query));
  for (const query of queries) query.addEventListener('change', onChange);
  return () => {
    for (const query of queries) query.removeEventListener('change', onChange);
  };
}

export function useTabletControls() {
  return useSyncExternalStore(subscribe, detectsTablet, () => false);
}
