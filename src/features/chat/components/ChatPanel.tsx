import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import type { ChatMessage } from '../hooks/useChat';
import '../../../styles/hud.css';

const CHAT_POSITION_KEY = 'our-tiny-home:chat-position';
const CHAT_MARGIN = 16;

interface ChatPosition {
  left: number;
  top: number;
}

function readChatPosition(): ChatPosition | null {
  try {
    const value = localStorage.getItem(CHAT_POSITION_KEY);
    if (!value) return null;
    const position = JSON.parse(value) as Partial<ChatPosition>;
    const left = position.left;
    const top = position.top;
    if (typeof left !== 'number' || typeof top !== 'number') return null;
    return { left, top };
  } catch {
    return null;
  }
}

function writeChatPosition(position: ChatPosition) {
  try {
    localStorage.setItem(CHAT_POSITION_KEY, JSON.stringify(position));
  } catch {
    // Ignore storage errors.
  }
}

interface Props {
  messages: ChatMessage[];
  userId: string | null;
  partnerName: string;
  onSend: (text: string) => void;
  onMarkRead: () => void;
  onClose: () => void;
}

export default function ChatPanel({
  messages,
  userId,
  partnerName,
  onSend,
  onMarkRead,
  onClose,
}: Props) {
  const [text, setText] = useState('');
  const [position, setPosition] = useState<ChatPosition | null>(readChatPosition);
  const [dragging, setDragging] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ offsetX: number; offsetY: number; pointerId: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const prevLengthRef = useRef(0);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current && messages.length > prevLengthRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
    prevLengthRef.current = messages.length;
  }, [messages]);

  // Mark messages as read when panel opens
  useEffect(() => {
    onMarkRead();
  }, [messages.length, onMarkRead]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text);
    setText('');
  }

  function formatTime(iso: string) {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function clampPosition(left: number, top: number): ChatPosition {
    const panel = panelRef.current;
    const width = panel?.offsetWidth ?? 360;
    const height = panel?.offsetHeight ?? 480;
    return {
      left: Math.min(Math.max(CHAT_MARGIN, left), Math.max(CHAT_MARGIN, window.innerWidth - width - CHAT_MARGIN)),
      top: Math.min(Math.max(CHAT_MARGIN, top), Math.max(CHAT_MARGIN, window.innerHeight - height - CHAT_MARGIN)),
    };
  }

  function handleDragStart(event: PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('button')) return;
    const panel = panelRef.current;
    if (!panel) return;
    const bounds = panel.getBoundingClientRect();
    dragRef.current = {
      offsetX: event.clientX - bounds.left,
      offsetY: event.clientY - bounds.top,
      pointerId: event.pointerId,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    event.preventDefault();
  }

  function handleDrag(event: PointerEvent<HTMLDivElement>) {
    if (!dragRef.current || dragRef.current.pointerId !== event.pointerId) return;
    const nextPosition = clampPosition(
      event.clientX - dragRef.current.offsetX,
      event.clientY - dragRef.current.offsetY,
    );
    setPosition(nextPosition);
    writeChatPosition(nextPosition);
  }

  function handleDragEnd(event: PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    event.currentTarget.releasePointerCapture(event.pointerId);
  }

  return (
    <div
      ref={panelRef}
      className={`chat-panel${dragging ? ' is-dragging' : ''}`}
      style={position ? { left: position.left, top: position.top, right: 'auto', bottom: 'auto' } : undefined}
    >
      {/* Header */}
      <div
        className="chat-panel__header"
        onPointerDown={handleDragStart}
        onPointerMove={handleDrag}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
        aria-label="Drag chat window"
      >
        <div className="chat-panel__title">
          <div>💬 Chat with {partnerName}</div>
          <div className="chat-panel__count">
            {messages.length} message{messages.length !== 1 ? 's' : ''}
          </div>
        </div>
        <button
          className="chat-panel__close"
          type="button"
          onClick={onClose}
          aria-label="Close chat"
        >
          ✕
        </button>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        className="chat-panel__messages"
      >
        {messages.length === 0 ? (
          <div className="chat-panel__empty">
            Say hello 💕
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.sender_id === userId;
            return (
              <div
                key={msg.id}
                className={`chat-message${isMe ? ' is-mine' : ''}`}
              >
                <div className="chat-message__bubble">
                  {msg.text}
                </div>
                <div className="chat-message__meta">
                  <span>{formatTime(msg.created_at)}</span>
                  {isMe && msg.read_at && <span>✓✓</span>}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={handleSubmit}
        className="chat-panel__composer"
      >
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a message..."
          maxLength={2000}
          className="chat-panel__input"
        />
        <button
          type="submit"
          className="chat-panel__send"
          disabled={!text.trim()}
        >
          Send
        </button>
      </form>
    </div>
  );
}