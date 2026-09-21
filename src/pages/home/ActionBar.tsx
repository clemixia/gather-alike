import Icon from '../../ui/Icon';
import '../../styles/hud.css';

interface Props {
  chatOpen: boolean;
  emojiOpen: boolean;
  unreadCount: number;
  editMode: boolean;
  onToggleChat: () => void;
  onWave: () => void;
  onOpenEmoji: () => void;
  onToggleEdit: () => void;
}

export default function ActionBar({
  chatOpen,
  emojiOpen,
  unreadCount,
  editMode,
  onToggleChat,
  onWave,
  onOpenEmoji,
  onToggleEdit,
}: Props) {
  return (
    <div className="hud-bar hud-cluster" role="toolbar" aria-label="Home actions">
      <HudIcon
        name="message"
        title="Chat"
        onClick={onToggleChat}
        active={chatOpen}
        badge={unreadCount > 0 ? unreadCount : undefined}
      />
      <HudIcon name="hand" title="Wave" onClick={onWave} />
      <HudIcon name="smile" title="Send a reaction" onClick={onOpenEmoji} active={emojiOpen} />
      <HudIcon name="sofa" title="Edit furniture" onClick={onToggleEdit} active={editMode} />
    </div>
  );
}

function HudIcon({
  name,
  title,
  onClick,
  active,
  badge,
}: {
  name: 'message' | 'hand' | 'smile' | 'sofa';
  title: string;
  onClick: () => void;
  active?: boolean;
  badge?: number;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      className={`hud-btn ${active ? 'is-on' : ''}`}
      onClick={onClick}
    >
      <Icon name={name} size={18} />
      {badge !== undefined && <span className="hud-badge">{badge}</span>}
    </button>
  );
}
