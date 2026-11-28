import { useCallback, useRef, useState, type RefObject } from 'react';
import type { PeerConnection } from '../webrtc/PeerConnection';
import type { CallState } from '../webrtc/types';

const DISPLAY_MEDIA_OPTIONS = { video: true, audio: true, systemAudio: 'include' } as const;

interface ActiveShare {
  peer: PeerConnection;
  stream: MediaStream;
  video: MediaStreamTrack;
  senders: RTCRtpSender[];
  onEnded: () => void;
}

function stopTracks(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop();
}

export function useScreenShare(
  peerRef: RefObject<PeerConnection | null>,
  callStateRef: RefObject<CallState>,
  publishShare: (id: string | null) => void,
) {
  const supported = typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function';
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shareRef = useRef<ActiveShare | null>(null);
  const pickerRef = useRef<AbortController | null>(null);

  const getShareId = useCallback(() => shareRef.current?.stream.id ?? null, []);

  const releaseShare = useCallback(() => {
    const share = shareRef.current;
    if (!share) return null;
    shareRef.current = null;
    share.video.removeEventListener('ended', share.onEnded);
    stopTracks(share.stream);
    setStream(null);
    return share;
  }, []);

  const stopShare = useCallback(() => {
    const share = releaseShare();
    if (!share || peerRef.current !== share.peer) return;
    for (const sender of share.senders) share.peer.removeTrack(sender);
    publishShare(null);
  }, [peerRef, publishShare, releaseShare]);

  const resetShare = useCallback(() => {
    pickerRef.current?.abort();
    pickerRef.current = null;
    releaseShare();
    setPending(false);
    setError(null);
  }, [releaseShare]);

  const startShare = useCallback(async () => {
    const peer = peerRef.current;
    if (!supported || !peer || callStateRef.current !== 'connected' || pickerRef.current || shareRef.current) return;

    const picker = new AbortController();
    pickerRef.current = picker;
    setPending(true);
    setError(null);
    try {
      const capture = await navigator.mediaDevices.getDisplayMedia(DISPLAY_MEDIA_OPTIONS);
      if (picker.signal.aborted || peerRef.current !== peer) {
        stopTracks(capture);
        return;
      }

      const video = capture.getVideoTracks()[0];
      if (!video || video.readyState !== 'live') {
        stopTracks(capture);
        setError('Choose a screen, window, or tab to share.');
        return;
      }

      const share: ActiveShare = {
        peer, stream: capture, video, senders: [],
        onEnded: () => { if (shareRef.current === share) stopShare(); },
      };
      shareRef.current = share;
      video.addEventListener('ended', share.onEnded, { once: true });
      for (const track of capture.getTracks()) {
        share.senders.push(peer.addTrack(track, capture));
      }
      publishShare(capture.id);
      setStream(capture);
    } catch (cause) {
      if (picker.signal.aborted) return;
      stopShare();
      if (!(cause instanceof DOMException) || cause.name !== 'NotAllowedError') {
        setError('Couldn’t share the screen. Try choosing a different source.');
      }
    } finally {
      if (pickerRef.current === picker) {
        pickerRef.current = null;
        setPending(false);
      }
    }
  }, [callStateRef, peerRef, publishShare, stopShare, supported]);

  return { stream, pending, error, supported, getShareId, startShare, stopShare, resetShare };
}
