import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase';
import CallPanelFrame from './CallPanelFrame';

const VDO_ORIGIN = 'https://vdo.ninja/';
const ROOM_VALUE = /^[a-f0-9]{32}$/;

interface VdoCallPanelProps {
  coupleId: string;
  partnerName: string;
  displayName: string;
  onEndCall: () => void;
}

function meetingUrl(roomCode: string, password: string, displayName: string) {
  const url = new URL(VDO_ORIGIN);
  // VDO.Ninja reads fragment parameters without sending the password in the HTTP request.
  url.hash = new URLSearchParams({
    room: roomCode,
    password,
    label: displayName,
    webcam: '',
    autostart: '',
    screensharebutton: '',
    hideheader: '',
    nohangupbutton: '',
    nofileshare: '',
    nowebsite: '',
    chatbutton: '0',
    showlabels: '',
    style: '6',
    mute: '',
    videomute: '',
  }).toString();
  return url.href;
}

export default function VdoCallPanel({ coupleId, partnerName, displayName, onEndCall }: VdoCallPanelProps) {
  const [nickname] = useState(displayName);
  const [roomUrl, setRoomUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function loadRoom() {
      try {
        const { data, error } = await supabase.rpc('get_vdo_call_room', { p_couple_id: coupleId })
          .abortSignal(controller.signal).single<{ room_code: string; room_password: string }>();
        if (controller.signal.aborted) return;
        if (error || typeof data?.room_code !== 'string' || typeof data.room_password !== 'string' ||
          !ROOM_VALUE.test(data.room_code) || !ROOM_VALUE.test(data.room_password)) {
          setFailed(true);
          return;
        }
        setRoomUrl(meetingUrl(data.room_code, data.room_password, nickname));
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void loadRoom();
    return () => controller.abort();
  }, [attempt, coupleId, nickname]);

  return (
    <CallPanelFrame partnerName={partnerName} onEndCall={onEndCall}
      tone={failed ? 'error' : 'pending'} statusText={failed ? 'Unavailable' : roomUrl ? 'VDO.Ninja' : 'Opening room…'}>
      <div className="call-panel__body">
        {roomUrl ? (
          <iframe
            className="call-panel__embed"
            src={roomUrl}
            title="VDO.Ninja video call"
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
