import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react';
import { STATUS_ART, type PresenceStatus } from '../../../game/world/playerStatus';
import FloatingPanel from '../../../ui/FloatingPanel';
import Icon from '../../../ui/Icon';
import type { ChatMessage } from '../hooks/useChat';

interface Props {
  messages: ChatMessage[];
  loading: boolean;
  userId: string | null;
  partnerName: string;
  partnerStatus: PresenceStatus;
  onSend: (text: string) => Promise<boolean>;
  onMarkRead: () => void;
  onClose: () => void;
}

const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export default function ChatPanel({ messages, loading, userId, partnerName, partnerStatus, onSend, onMarkRead, onClose }: Props) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);
  const previousMessage = useRef<string | undefined>(undefined);
  const lastMessage = messages.at(-1);
  const status = STATUS_ART[partnerStatus];

  useEffect(() => {
    const log = scrollRef.current;
    if (log && lastMessage?.id !== previousMessage.current && (nearBottom.current || lastMessage?.sender_id === userId)) {
      log.scrollTop = log.scrollHeight;
    }
    previousMessage.current = lastMessage?.id;
  }, [lastMessage, userId]);

  useEffect(() => {
    onMarkRead();
  }, [onMarkRead]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setSendFailed(false);
    try {
      if (await onSend(text)) setText('');
      else setSendFailed(true);
    } catch {
      setSendFailed(true);
    } finally {
      setSending(false);
    }
  }

  return (
    <FloatingPanel
      className="chat-panel"
      positionKey="our-tiny-home:chat-position"
      icon="message"
      title={partnerName}
      detail={<span className="chat-panel__presence"><span className="chat-panel__presence-dot" aria-hidden="true" style={{ backgroundColor: status.color }} />{status.label}</span>}
      closeLabel="Close chat"
      onClose={onClose}
    >
      <div
        ref={scrollRef}
        className="chat-panel__messages"
        role="log"
        aria-label="Chat messages"
        onScroll={({ currentTarget }) => {
          nearBottom.current = currentTarget.scrollHeight - currentTarget.scrollTop - currentTarget.clientHeight < 48;
        }}
      >
        {messages.length === 0 && (
          <div className="chat-panel__empty">
            <Icon name="message" size={25} />
            <span>{loading ? 'Loading messages…' : 'Say hello'}</span>
          </div>
        )}
        {messages.map((msg, index) => {
          const isMe = msg.sender_id === userId;
          const date = new Date(msg.created_at);
          const previous = messages[index - 1];
          const startsDay = !previous || new Date(previous.created_at).toDateString() !== date.toDateString();
          return (
            <Fragment key={msg.id}>
              {startsDay && <div className="chat-panel__day">{dateFormat.format(date)}</div>}
              <div className={`chat-message${isMe ? ' is-mine' : ''}`}>
                <div className="chat-message__bubble">
                  <span className="chat-message__text">{msg.text}</span>
                  <span className="chat-message__meta">
                    <time dateTime={msg.created_at}>{timeFormat.format(date)}</time>
                    {isMe && (
                      <span className={msg.read_at ? 'is-read' : ''} role="img" aria-label={msg.read_at ? 'Read' : 'Sent'} title={msg.read_at ? 'Read' : 'Sent'}>
                        <Icon name={msg.read_at ? 'checkDouble' : 'check'} size={14} />
                      </span>
                    )}
                  </span>
                </div>
              </div>
            </Fragment>
          );
        })}
      </div>

      {sendFailed && <p className="chat-panel__error" role="alert">Couldn’t send the message. Try again.</p>}
      <form onSubmit={handleSubmit} className="chat-panel__composer">
        <input
          type="text"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setSendFailed(false);
          }}
          readOnly={sending}
          aria-label="Message"
          placeholder="Write a message…"
          maxLength={2000}
          className="chat-panel__input"
        />
        <button
          type="submit"
          className="chat-panel__send"
          aria-label={sending ? 'Sending message' : 'Send message'}
          aria-busy={sending}
          title="Send message"
          disabled={sending || !text.trim()}
        >
          <Icon name="send" size={19} />
        </button>
      </form>
    </FloatingPanel>
  );
}
