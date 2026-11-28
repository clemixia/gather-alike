import { useEffect, useRef, useState } from 'react';
import { EMOJI_GROUPS, REACTION_EMOJI_COLUMNS, REACTION_EMOJI_URL, REACTION_EMOJIS } from '../../../game/assets/reactionEmoji';
import Icon from '../../../ui/Icon';
import '../../../styles/hud.css';

interface Props {
  onSelect: (emoji: string) => void;
  onClose: () => void;
}

export default function EmojiPicker({ onSelect, onClose }: Props) {
  const [category, setCategory] = useState<number | null>(null);
  const pickerRef = useRef<HTMLElement>(null);
  const visible = category === null ? REACTION_EMOJIS : REACTION_EMOJIS.filter((item) => item.row === category);

  useEffect(() => {
    const trigger = document.activeElement;
    pickerRef.current?.focus();
    return () => {
      if (trigger instanceof HTMLElement) trigger.focus();
    };
  }, []);

  return (
    <div className="emoji-picker-backdrop" onClick={onClose}>
      <section
        className="emoji-picker"
        id="reaction-picker"
        ref={pickerRef}
        role="dialog"
        aria-labelledby="reaction-picker-title"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          event.stopPropagation();
          onClose();
        }}
      >
        <header className="emoji-picker__header">
          <Icon name="smile" size={19} />
          <h2 id="reaction-picker-title">Reactions</h2>
          <button className="floating-panel__close" type="button" onClick={onClose} aria-label="Close reactions">
            <Icon name="close" size={15} />
          </button>
        </header>

        <div className="emoji-picker__categories" role="group" aria-label="Reaction categories">
          <button type="button" aria-pressed={category === null} onClick={() => setCategory(null)}>All</button>
          {EMOJI_GROUPS.map((group, index) => (
            <button key={group.label} type="button" aria-pressed={category === index} onClick={() => setCategory(index)}>
              {group.label}
            </button>
          ))}
        </div>

        <div className="emoji-picker__grid" role="group" aria-label="Choose an emoji">
          {visible.map(({ emoji, label, row, column }) => (
            <button
              className="emoji-picker__item"
              key={emoji}
              type="button"
              title={label}
              aria-label={label}
              onClick={() => {
                onSelect(emoji);
                onClose();
              }}
            >
              <span className="emoji-picker__glyph" aria-hidden="true" style={{
                backgroundImage: `url(${REACTION_EMOJI_URL})`,
                backgroundSize: `${REACTION_EMOJI_COLUMNS * 100}% ${EMOJI_GROUPS.length * 100}%`,
                backgroundPosition: `${100 * column / (REACTION_EMOJI_COLUMNS - 1)}% ${100 * row / (EMOJI_GROUPS.length - 1)}%`,
              }} />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
