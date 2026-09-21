import '../../../styles/hud.css';

const EMOJIS = ['❤️', '🥺', '😂', '😘', '😭', '😍', '🫂', '✨', '🌸', '💕', '🥰', '💖'];

interface Props {
  onSelect: (emoji: string) => void;
  onClose: () => void;
}

export default function EmojiPicker({ onSelect, onClose }: Props) {
  return (
    <div
      className="emoji-picker-backdrop"
      onClick={onClose}
    >
      <div
        className="emoji-picker"
        onClick={(e) => e.stopPropagation()}
      >
        {EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => {
              onSelect(emoji);
              onClose();
            }}
            className="emoji-picker__item"
            title={emoji}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}