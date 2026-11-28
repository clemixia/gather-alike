import type { ReactNode } from 'react';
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
  return (
    <div className="hud-bar hud-cluster" role="group" aria-label="Media, reactions, and status">
      {children}
      <span className="hud-bar__separator" aria-hidden="true" />
      <button className="hud-btn" type="button" title="Wave" aria-label="Wave" onClick={onWave}>
        <Icon name="hand" size={18} />
      </button>
      <button
        className={`hud-btn${emojiOpen ? ' is-on' : ''}`}
        type="button"
        title="Send a reaction"
        aria-label="Send a reaction"
        aria-pressed={emojiOpen}
        onClick={onOpenEmoji}
      >
        <Icon name="smile" size={18} />
      </button>
      <span className="hud-bar__separator" aria-hidden="true" />
      {statusControl}
    </div>
  );
}
