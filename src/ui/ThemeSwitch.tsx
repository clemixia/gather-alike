import { useEffect, useRef, useSyncExternalStore, type MouseEvent as ReactMouseEvent } from 'react';
import { getTheme, subscribeTheme, type Theme } from '../lib/theme';
import { isThemeRevealActive, revealTheme } from '../lib/themeReveal';
import Icon from './Icon';
import '../styles/theme-switch.css';

const options = [
  { value: 'light', label: 'Light mode', icon: 'sun' },
  { value: 'dark', label: 'Dark mode', icon: 'moon' },
] as const;

function selectTheme(theme: Theme, event: ReactMouseEvent<HTMLButtonElement>) {
  const bounds = event.currentTarget.getBoundingClientRect();
  const x = event.detail ? event.clientX : bounds.left + bounds.width / 2;
  const y = event.detail ? event.clientY : bounds.top + bounds.height / 2;
  revealTheme(theme, x, y);
}

export default function ThemeSwitch() {
  const theme = useSyncExternalStore(subscribeTheme, getTheme);
  const switchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleSnapshotClick(event: MouseEvent) {
      const root = document.documentElement;
      // The view transition snapshot can route a tap to the page instead of the switch.
      if (!isThemeRevealActive() || event.defaultPrevented || !event.detail ||
          (event.target !== root && event.target !== document.body)) return;

      const { clientX: x, clientY: y } = event;
      const option = options.find(({ value }) => {
        const bounds = switchRef.current?.querySelector(`button[value="${value}"]`)?.getBoundingClientRect();
        return bounds && x >= bounds.left && x < bounds.right && y >= bounds.top && y < bounds.bottom;
      });
      if (!option) return;
      event.preventDefault();
      revealTheme(option.value, x, y);
    }

    document.addEventListener('click', handleSnapshotClick);
    return () => document.removeEventListener('click', handleSnapshotClick);
  }, []);

  return (
    <div ref={switchRef} className="theme-switch" role="group" aria-label="Color theme">
      {options.map(({ value, label, icon }) => (
        <button key={value} type="button" value={value} aria-label={label} title={label} aria-pressed={theme === value}
          onClick={(event) => selectTheme(value, event)}>
          <Icon name={icon} size={17} />
        </button>
      ))}
    </div>
  );
}
