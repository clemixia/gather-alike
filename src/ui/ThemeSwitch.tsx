import { useSyncExternalStore, type MouseEvent } from 'react';
import { getTheme, subscribeTheme, type Theme } from '../lib/theme';
import { revealTheme } from '../lib/themeReveal';
import Icon from './Icon';
import '../styles/theme-switch.css';

const options = [
  { value: 'light', label: 'Light mode', icon: 'sun' },
  { value: 'dark', label: 'Dark mode', icon: 'moon' },
] as const;

function selectTheme(theme: Theme, event: MouseEvent<HTMLButtonElement>) {
  const bounds = event.currentTarget.getBoundingClientRect();
  const x = event.detail ? event.clientX : bounds.left + bounds.width / 2;
  const y = event.detail ? event.clientY : bounds.top + bounds.height / 2;
  revealTheme(theme, x, y);
}

export default function ThemeSwitch() {
  const theme = useSyncExternalStore(subscribeTheme, getTheme);

  return (
    <div className="theme-switch" role="group" aria-label="Color theme">
      {options.map(({ value, label, icon }) => (
        <button key={value} type="button" aria-label={label} title={label} aria-pressed={theme === value}
          onClick={(event) => selectTheme(value, event)}>
          <Icon name={icon} size={17} />
        </button>
      ))}
    </div>
  );
}
