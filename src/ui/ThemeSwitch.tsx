import { useSyncExternalStore, type MouseEvent } from 'react';
import { getTheme, setTheme, subscribeTheme, type Theme } from '../lib/theme';
import Icon from './Icon';
import '../styles/theme-switch.css';

const options = [
  { value: 'light', label: 'Light mode', icon: 'sun' },
  { value: 'dark', label: 'Dark mode', icon: 'moon' },
] as const;

function selectTheme(theme: Theme, event: MouseEvent<HTMLButtonElement>) {
  const button = event.currentTarget;
  const ripple = button.querySelector<HTMLElement>('.theme-switch__ripple');

  if (ripple?.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const bounds = button.getBoundingClientRect();
    const x = event.detail ? event.clientX - bounds.left : bounds.width / 2;
    const y = event.detail ? event.clientY - bounds.top : bounds.height / 2;
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;
    ripple.getAnimations().forEach((animation) => animation.cancel());
    ripple.animate([
      { transform: 'translate(-50%, -50%) scale(0.12)', opacity: 1 },
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 },
    ], { duration: 420, easing: 'cubic-bezier(0.2, 0.65, 0.3, 1)' });
  }

  setTheme(theme);
}

export default function ThemeSwitch() {
  const theme = useSyncExternalStore(subscribeTheme, getTheme);

  return (
    <div className="theme-switch" role="group" aria-label="Color theme">
      {options.map(({ value, label, icon }) => (
        <button key={value} type="button" aria-label={label} title={label} aria-pressed={theme === value}
          onClick={(event) => selectTheme(value, event)}>
          <span className="theme-switch__ripple" aria-hidden="true" />
          <Icon name={icon} size={17} />
        </button>
      ))}
    </div>
  );
}
