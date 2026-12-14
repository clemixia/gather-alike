export type Theme = 'light' | 'dark';

const THEME_KEY = 'our-tiny-home:theme';
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

function savedTheme(): Theme | null {
  try {
    const theme = localStorage.getItem(THEME_KEY);
    return theme === 'light' || theme === 'dark' ? theme : null;
  } catch {
    return null;
  }
}

let preference = savedTheme();

export function getTheme(): Theme {
  return preference ?? (systemTheme.matches ? 'dark' : 'light');
}

function applyTheme() {
  const root = document.documentElement;
  root.dataset.theme = getTheme();
  const background = getComputedStyle(root).getPropertyValue('--bg').trim();
  if (background) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
  listeners.forEach((listener) => listener());
}

export function initializeTheme() {
  applyTheme();
  systemTheme.addEventListener('change', () => {
    if (!preference) applyTheme();
  });
  window.addEventListener('storage', (event) => {
    if (event.key !== THEME_KEY && event.key !== null) return;
    preference = savedTheme();
    applyTheme();
  });
}

export function setTheme(theme: Theme) {
  preference = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // The current page can still use the selected theme.
  }
  applyTheme();
}

export function subscribeTheme(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
