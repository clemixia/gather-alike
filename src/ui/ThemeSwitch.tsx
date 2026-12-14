import { useSyncExternalStore } from 'react';
import { getTheme, setTheme, subscribeTheme } from '../lib/theme';
import Icon from './Icon';
import '../styles/theme-switch.css';

export default function ThemeSwitch() {
  const theme = useSyncExternalStore(subscribeTheme, getTheme);

  return (
    <div className="theme-switch" role="group" aria-label="Color theme">
      <button type="button" aria-label="Light mode" title="Light mode" aria-pressed={theme === 'light'}
        onClick={() => setTheme('light')}>
        <Icon name="sun" size={17} />
      </button>
      <button type="button" aria-label="Dark mode" title="Dark mode" aria-pressed={theme === 'dark'}
        onClick={() => setTheme('dark')}>
        <Icon name="moon" size={17} />
      </button>
    </div>
  );
}
