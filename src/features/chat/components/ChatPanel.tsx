import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ChatMessage } from '../hooks/useChat';
import FloatingPanel from '../../../ui/FloatingPanel';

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

  return (
    <FloatingPanel
      className="chat-panel"
      positionKey="our-tiny-home:chat-position"
      title={`💬 Chat with ${partnerName}`}
      detail={`${messages.length} message${messages.length !== 1 ? 's' : ''}`}
      closeLabel="Close chat"
      onClose={onClose}
    >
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
    </FloatingPanel>
  );
}