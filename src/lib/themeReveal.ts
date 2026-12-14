import { getTheme, setTheme, type Theme } from './theme';

const instantTheme = window.matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
let cancelReveal: (() => void) | undefined;

export function isThemeRevealActive() {
  return Boolean(cancelReveal);
}

function setWaveGeometry(element: HTMLElement, x: number, y: number) {
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  element.style.setProperty('--theme-reveal-origin', `${x}px ${y}px`);
  element.style.setProperty('--theme-reveal-distance', `${Math.ceil(radius)}px`);
}

function revealPage(theme: Theme, x: number, y: number) {
  const root = document.documentElement;
  setWaveGeometry(root, x, y);
  root.dataset.themeReveal = typeof CSS.registerProperty === 'function' ? 'rim' : 'circle';

  let cancelled = false;
  // The browser captures the previous appearance before applying the destination theme.
  const transition = document.startViewTransition(() => {
    if (!cancelled) setTheme(theme);
  });

  function cleanup() {
    if (cancelReveal !== cancel) return;
    delete root.dataset.themeReveal;
    root.style.removeProperty('--theme-reveal-origin');
    root.style.removeProperty('--theme-reveal-distance');
    cancelReveal = undefined;
  }

  function cancel() {
    cancelled = true;
    transition.skipTransition();
    cleanup();
  }

  cancelReveal = cancel;
  void transition.ready.catch(() => {});
  void transition.finished.then(cleanup, cleanup);
}

function revealWithColor(theme: Theme, x: number, y: number, sameTheme: boolean) {
  const layer = document.createElement('div');
  layer.className = sameTheme ? 'theme-reveal-pulse' : 'theme-reveal-fill';
  layer.dataset.destination = theme;
  layer.setAttribute('aria-hidden', 'true');
  setWaveGeometry(layer, x, y);
  if (sameTheme) {
    layer.style.left = `${x}px`;
    layer.style.top = `${y}px`;
  }

  function cancel() {
    layer.remove();
    cancelReveal = undefined;
  }

  function finish() {
    if (cancelReveal !== cancel) return;
    if (!sameTheme) setTheme(theme);
    cancel();
  }

  cancelReveal = cancel;
  layer.addEventListener('animationend', finish, { once: true });
  layer.addEventListener('animationcancel', finish, { once: true });
  document.body.append(layer);
}

export function revealTheme(theme: Theme, x: number, y: number) {
  cancelReveal?.();
  if (instantTheme.matches) {
    setTheme(theme);
    return;
  }

  const sameTheme = theme === getTheme();
  if (sameTheme) setTheme(theme);
  if (!sameTheme && typeof document.startViewTransition === 'function') {
    revealPage(theme, x, y);
  } else {
    revealWithColor(theme, x, y, sameTheme);
  }
}
