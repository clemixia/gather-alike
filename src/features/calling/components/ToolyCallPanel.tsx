import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase';
import CallPanelFrame from './CallPanelFrame';

const TOOLY_EMBED = 'https://tooly.sh/video-call?embed=1';

interface ToolyCallPanelProps {
  coupleId: string;
  partnerName: string;
  onEndCall: () => void;
}

export default function ToolyCallPanel({ coupleId, partnerName, onEndCall }: ToolyCallPanelProps) {
  const [room, setRoom] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function loadRoom() {
      try {
        const { data, error } = await supabase.rpc('get_tooly_call_room', { p_couple_id: coupleId })
          .abortSignal(controller.signal);
        if (controller.signal.aborted) return;
        if (error || typeof data !== 'string' || !/^[a-f0-9]{32}$/.test(data)) {
          setFailed(true);
          return;
        }
        setRoom(data);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void loadRoom();
    return () => controller.abort();
  }, [attempt, coupleId]);

  return (
    <CallPanelFrame className="call-panel--tooly" partnerName={partnerName} onEndCall={onEndCall}
      tone={failed ? 'error' : 'pending'} statusText={failed ? 'Unavailable' : room ? 'Huddle' : 'Opening room…'}>
      <div className="call-panel__body">
        {room ? (
          <iframe
            className="call-panel__embed"
            src={`${TOOLY_EMBED}&room=${room}`}
            title="Huddle video call by Tooly"
            allow="clipboard-write; camera; microphone; display-capture; fullscreen; autoplay"
            allowFullScreen
            referrerPolicy="no-referrer"
          />
        ) : failed ? (
          <div className="call-panel__embed-message">
            <p className="call-panel__error" role="alert">Couldn’t open your call room.</p>
            <button className="call-panel__action" type="button" onClick={() => {
              setFailed(false);
              setAttempt((previous) => previous + 1);
            }}>Try again</button>
          </div>
        ) : (
          <p className="call-panel__embed-message">Preparing a room for you and your partner…</p>
        )}
      </div>
    </CallPanelFrame>
  );
}
