import type { MouseEvent, ReactNode } from 'react';
import Icon from '../../ui/Icon';
import '../../styles/hud.css';

interface Props {
  emojiOpen: boolean;
  onWave: () => void;
  onOpenEmoji: () => void;
  children: ReactNode;
  statusControl: ReactNode;
}

export default function ActionBar({ emojiOpen, onWave, onOpenEmoji, children, statusControl }: Props) {
  function wave(event: MouseEvent<HTMLButtonElement>) {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const hand = event.currentTarget.querySelector('.icon');
      hand?.getAnimations().forEach((animation) => animation.cancel());
      hand?.animate(
        [0, -23, 19, -17, 14, 0].map((angle) => ({ transform: `rotate(${angle}deg)` })),
        { duration: 560, easing: 'ease-in-out' },
      );
    }
    onWave();
  }

  return (
    <div className="hud-bar hud-cluster" role="group" aria-label="Media, reactions, and status">
      {children}
      <span className="hud-bar__separator" aria-hidden="true" />
      <button className="hud-btn" type="button" title="Wave" aria-label="Wave" onClick={wave}>
        <Icon name="hand" size={18} />
      </button>
      <button
        className={`hud-btn${emojiOpen ? ' is-on' : ''}`}
        type="button"
        title="Send a reaction"
        aria-label="Send a reaction"
        aria-expanded={emojiOpen}
        aria-controls={emojiOpen ? 'reaction-picker' : undefined}
        aria-haspopup="dialog"
        onClick={onOpenEmoji}
      >
        <Icon name="smile" size={18} />
      </button>
      <span className="hud-bar__separator" aria-hidden="true" />
      {statusControl}
    </div>
  );
}
