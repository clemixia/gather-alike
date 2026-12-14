import { useSyncExternalStore, type MouseEvent } from 'react';
import { getTheme, setTheme, subscribeTheme, type Theme } from '../lib/theme';
import Icon from './Icon';
import '../styles/theme-switch.css';

const options = [
  { value: 'light', label: 'Light mode', icon: 'sun' },
  { value: 'dark', label: 'Dark mode', icon: 'moon' },
] as const;

let activeRipple: Animation | undefined;

function selectTheme(theme: Theme, event: MouseEvent<HTMLButtonElement>) {
  setTheme(theme);

  activeRipple?.cancel();
  if (!Element.prototype.animate || window.matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)').matches) return;

  const bounds = event.currentTarget.getBoundingClientRect();
  const x = event.detail ? event.clientX : bounds.left + bounds.width / 2;
  const y = event.detail ? event.clientY : bounds.top + bounds.height / 2;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const size = 112;
  const scale = (radius * 2 * 1.2) / size;

  const layer = document.createElement('div');
  layer.className = 'theme-ripple';
  layer.setAttribute('aria-hidden', 'true');
  const wave = document.createElement('span');
  wave.style.left = `${x}px`;
  wave.style.top = `${y}px`;
  wave.style.width = `${size}px`;
  layer.append(wave);
  document.body.append(layer);

  const animation = wave.animate([
    { transform: 'translate(-50%, -50%) scale(0.15)', opacity: 1 },
    { opacity: 0.9, offset: 0.65 },
    { transform: `translate(-50%, -50%) scale(${scale})`, opacity: 0 },
  ], { duration: 820, easing: 'cubic-bezier(0.33, 0.12, 0.44, 1)' });
  activeRipple = animation;

  function removeRipple() {
    layer.remove();
    if (activeRipple === animation) activeRipple = undefined;
  }

  void animation.finished.then(removeRipple, removeRipple);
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
