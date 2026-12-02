import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../../lib/supabase';
import { loadCallIceServers } from '../webrtc/iceServers';
import { PeerConnection } from '../webrtc/PeerConnection';
import type { CallState, SignalMessage } from '../webrtc/types';
import { useCallDevices } from './useCallDevices';
import { useScreenShare } from './useScreenShare';

const SIGNAL_INTERVAL = 1_500;
const CONNECT_TIMEOUT = 40_000;
const RECOVERY_TIMEOUT = 30_000;
const ICE_RETRY_INTERVAL = 6_000;

interface UseCallOptions {
  coupleId: string | null;
  userId: string | null;
  partnerId: string | null;
  near: boolean;
  preferredMicEnabled: boolean;
  preferredCameraEnabled: boolean;
  onMicPreferenceChange: (enabled: boolean) => void;
  onCameraPreferenceChange: (enabled: boolean) => void;
  onRemoteEnd: () => void;
}

interface CallAttempt {
  id: string;
  controller: AbortController;
  remoteId: string | null;
  deadline: number;
  nextIceRetry: number;
  timer?: number;
  connected: boolean;
  sending: boolean;
  incoming: SignalMessage[];
  outgoing: SignalMessage[];
}

export function useCall({
  coupleId,
  userId,
  partnerId,
  near,
  preferredMicEnabled,
  preferredCameraEnabled,
  onMicPreferenceChange,
  onCameraPreferenceChange,
  onRemoteEnd,
}: UseCallOptions) {
  const supported = typeof window !== 'undefined' &&
    typeof window.RTCPeerConnection?.prototype.addTransceiver === 'function';
  const [callState, setCallState] = useState<CallState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [remoteScreenStream, setRemoteScreenStream] = useState<MediaStream | null>(null);

  const callStateRef = useRef<CallState>('idle');
  const nearRef = useRef(near);
  const preferencesRef = useRef({ mic: preferredMicEnabled, camera: preferredCameraEnabled });
  const manualEndedRef = useRef(false);
  const attemptRef = useRef<CallAttempt | null>(null);
  const previousRemoteIdRef = useRef<string | null>(null);
  const peerRef = useRef<PeerConnection | null>(null);
  const remoteMediaRef = useRef<{ mainId: string | null; screenId: string | null; screen: MediaStream | null }>({
    mainId: null, screenId: null, screen: null,
  });

  const channelRef = useRef<RealtimeChannel | null>(null);
  const joinedRef = useRef(false);
  const handlerRef = useRef<(message: SignalMessage) => void>(() => {});
  const {
    stream: localStream,
    streamRef: localStreamRef,
    beginDevices,
    resetDevices,
    toggleMic,
    toggleCamera,
    micEnabled,
    cameraEnabled,
    deviceNotice,
  } = useCallDevices(peerRef, onMicPreferenceChange, onCameraPreferenceChange);

  useEffect(() => { nearRef.current = near; }, [near]);
  useEffect(() => {
    preferencesRef.current = { mic: preferredMicEnabled, camera: preferredCameraEnabled };
  }, [preferredMicEnabled, preferredCameraEnabled]);

  const updateState = useCallback((state: CallState) => {
    callStateRef.current = state;
    setCallState(state);
  }, []);

  const broadcastSignal = useCallback(async (message: SignalMessage) => {
    if (!joinedRef.current || !channelRef.current || !userId) return false;
    try {
      const result = await channelRef.current.send({
        type: 'broadcast',
        event: 'signal',
        payload: { ...message, from: userId },
      });
      return result === 'ok';
    } catch {
      return false;
    }
  }, [userId]);

  const flushSignals = useCallback(async function flush() {
    const attempt = attemptRef.current;
    if (!attempt?.remoteId || attempt.sending || !joinedRef.current || !attempt.outgoing.length) return;
    const { remoteId } = attempt;
    attempt.sending = true;
    const batch = attempt.outgoing.splice(0);
    const results = await Promise.all(batch.map((message) =>
      broadcastSignal({ ...message, callId: attempt.id, replyTo: remoteId })));
    attempt.sending = false;
    if (attempt.controller.signal.aborted) return;
    const failed = batch.filter((_, index) => !results[index]);
    attempt.outgoing.unshift(...failed);
    if (!failed.length && attempt.outgoing.length) void flush();
  }, [broadcastSignal]);

  const queueSignal = useCallback((message: SignalMessage) => {
    attemptRef.current?.outgoing.push(message);
    void flushSignals();
  }, [flushSignals]);

  const publishShare = useCallback((screenShareId: string | null) => {
    queueSignal({ kind: 'screen-share', screenShareId });
  }, [queueSignal]);

  const {
    stream: localScreenStream,
    supported: screenShareSupported,
    pending: screenSharePending,
    error: screenShareError,
    getShareId,
    startShare,
    stopShare,
    resetShare,
  } = useScreenShare(peerRef, callStateRef, publishShare);

  const syncRemoteShare = useCallback((id: string | null) => {
    const media = remoteMediaRef.current;
    if (id === media.screenId) return;
    if (media.screen?.id === media.screenId) media.screen = null;
    media.screenId = id;
    setRemoteScreenStream(media.screen?.id === id ? new MediaStream(media.screen.getTracks()) : null);
  }, []);

  const receiveRemoteStream = useCallback((stream: MediaStream) => {
    const media = remoteMediaRef.current;
    if (!media.mainId && stream.id !== media.screenId) media.mainId = stream.id;
    if (stream.id === media.mainId) {
      setRemoteStream(new MediaStream(stream.getTracks()));
    } else {
      media.screen = stream;
      if (stream.id === media.screenId) setRemoteScreenStream(new MediaStream(stream.getTracks()));
    }
  }, []);

  const notifyHangup = useCallback(() => {
    const attempt = attemptRef.current;
    if (attempt) {
      void broadcastSignal({
        kind: 'call-end',
        callId: attempt.id,
        replyTo: attempt.remoteId ?? undefined,
      });
    }
  }, [broadcastSignal]);

  const cleanupCall = useCallback((state: CallState = 'idle') => {
    const attempt = attemptRef.current;
    if (attempt) {
      window.clearInterval(attempt.timer);
      attempt.controller.abort();
      previousRemoteIdRef.current = attempt.remoteId;
      attemptRef.current = null;
    }
    resetShare();
    resetDevices();
    remoteMediaRef.current = { mainId: null, screenId: null, screen: null };
    const peer = peerRef.current;
    peerRef.current = null;
    peer?.close();
    setRemoteStream(null);
    setRemoteScreenStream(null);
    updateState(state);
    if (state === 'idle') setError(null);
  }, [resetShare, resetDevices, updateState]);

  const endCall = useCallback(() => {
    manualEndedRef.current = Boolean(attemptRef.current || callStateRef.current === 'error') && nearRef.current;
    notifyHangup();
    cleanupCall();
  }, [notifyHangup, cleanupCall]);

  useEffect(() => {
    if (!coupleId || !userId || !supabase) return;

    const channel = supabase.channel(`call:${coupleId}`, {
      config: { broadcast: { self: false, ack: true } },
    });
    channel.on('broadcast', { event: 'signal' }, ({ payload }) => {
      const message = payload as SignalMessage;
      if (message?.from === partnerId) handlerRef.current(message);
    });

    channelRef.current = channel;
    channel.subscribe((status) => {
      if (channelRef.current !== channel) return;
      joinedRef.current = status === 'SUBSCRIBED';
      const attempt = attemptRef.current;
      if (joinedRef.current && attempt) {
        if (!attempt.remoteId) void broadcastSignal({ kind: 'call-start', callId: attempt.id });
        void flushSignals();
      }
    });

    return () => {
      notifyHangup();
      joinedRef.current = false;
      channelRef.current = null;
      cleanupCall();
      manualEndedRef.current = false;
      previousRemoteIdRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [coupleId, userId, partnerId, flushSignals, broadcastSignal, cleanupCall, notifyHangup]);

  const startCall = useCallback(async () => {
    if (!supported || !coupleId || !userId || !partnerId || !nearRef.current ||
      manualEndedRef.current || attemptRef.current) return;

    const polite = userId > partnerId;
    const attempt: CallAttempt = {
      id: crypto.randomUUID(),
      controller: new AbortController(),
      remoteId: null,
      deadline: performance.now() + CONNECT_TIMEOUT,
      nextIceRetry: performance.now() + ICE_RETRY_INTERVAL,
      connected: false,
      sending: false,
      incoming: [],
      outgoing: [],
    };
    attemptRef.current = attempt;
    updateState('starting');
    setError(null);
    const { signal } = attempt.controller;

    const fail = (message: string) => {
      cleanupCall('error');
      setError(message);
    };

    const tick = () => {
      const now = performance.now();
      if (now >= attempt.deadline) {
        fail(attempt.connected
          ? 'The call disconnected. Try again when your partner is nearby.'
          : 'Couldn’t connect to your partner. Check your connection and try again.');
        return;
      }
      if (!attempt.remoteId) {
        void broadcastSignal({ kind: 'call-start', callId: attempt.id });
      }
      void flushSignals();

      const peer = peerRef.current;
      const ice = peer?.pc.iceConnectionState;
      const needsRestart =
        callStateRef.current === 'reconnecting' || ice === 'failed' || ice === 'disconnected';
      if (!peer || now < attempt.nextIceRetry) return;
      attempt.nextIceRetry = now + ICE_RETRY_INTERVAL;
      if (peer.pc.signalingState === 'have-local-offer') peer.resendOffer();
      else if (peer.pc.remoteDescription && needsRestart) {
        if (polite) queueSignal({ kind: 'ice-restart' });
        else peer.restartIce();
      }
    };
    attempt.timer = window.setInterval(tick, SIGNAL_INTERVAL);
    tick();

    try {
      const iceServers = await loadCallIceServers(signal);
      if (signal.aborted) return;
      const peer = new PeerConnection({
        polite,
        iceServers,
        onSignal: (message) => {
          if (signal.aborted) return;
          queueSignal(message.kind === 'description' ? {
            ...message,
            mainStreamId: localStreamRef.current?.id,
            screenShareId: getShareId(),
          } : message);
        },
        onRemoteStream: (stream) => { if (!signal.aborted) receiveRemoteStream(stream); },
        onConnectionStateChange: (state) => {
          if (signal.aborted) return;
          if (state === 'connected') {
            attempt.connected = true;
            attempt.deadline = Infinity;
            updateState('connected');
          } else if (state === 'closed') {
            fail('The call disconnected. Try again when your partner is nearby.');
          } else if ((state === 'disconnected' || state === 'failed') &&
            attempt.connected && callStateRef.current !== 'reconnecting') {
            attempt.deadline = performance.now() + RECOVERY_TIMEOUT;
            attempt.nextIceRetry = performance.now() + SIGNAL_INTERVAL;
            updateState('reconnecting');
          }
        },
      });
      peerRef.current = peer;
      const { mic, camera } = preferencesRef.current;
      beginDevices(mic, camera);
      updateState('connecting');
      for (const message of attempt.incoming.splice(0)) peer.handleSignal(message);
    } catch {
      if (!signal.aborted) fail('Couldn’t start the call. Try again or reopen your home in a browser with WebRTC support.');
    }
  }, [
    supported, coupleId, userId, partnerId, broadcastSignal, flushSignals, queueSignal, cleanupCall,
    updateState, localStreamRef, getShareId, receiveRemoteStream, beginDevices,
  ]);

  useEffect(() => {
    handlerRef.current = (message) => {
      let attempt = attemptRef.current;
      const remoteId = message.callId;
      if (!remoteId || manualEndedRef.current) return;

      // A partner retrying with a new attempt can bring both sides back from a timeout.
      if (!attempt && callStateRef.current === 'error' && message.kind === 'call-start' &&
        !message.replyTo && remoteId !== previousRemoteIdRef.current) {
        void startCall();
        attempt = attemptRef.current;
      }
      if (!attempt) return;

      if (message.kind === 'call-start') {
        if (attempt.remoteId && attempt.remoteId !== remoteId) return;
        if (!message.replyTo) {
          void broadcastSignal({ kind: 'call-start', callId: attempt.id, replyTo: remoteId });
        } else if (message.replyTo === attempt.id && !attempt.remoteId) {
          attempt.remoteId = remoteId;
          void broadcastSignal({ kind: 'call-start', callId: attempt.id, replyTo: remoteId });
          void flushSignals();
        }
        return;
      }

      if (attempt.remoteId && attempt.remoteId !== remoteId) return;
      if (message.kind === 'call-end' &&
        (message.replyTo === attempt.id || (!message.replyTo && attempt.remoteId === remoteId))) {
        manualEndedRef.current = nearRef.current;
        cleanupCall();
        onRemoteEnd();
        return;
      }

      if (message.replyTo !== attempt.id || remoteId !== attempt.remoteId) return;
      if (message.kind === 'ice-restart') {
        if (userId && partnerId && userId < partnerId &&
          peerRef.current?.pc.signalingState === 'stable') {
          attempt.nextIceRetry = performance.now() + ICE_RETRY_INTERVAL;
          peerRef.current.restartIce();
        }
        return;
      }
      if (message.kind === 'screen-share' || message.kind === 'description') {
        if (typeof message.mainStreamId === 'string') remoteMediaRef.current.mainId = message.mainStreamId;
        const id = message.screenShareId;
        if (id === null || typeof id === 'string') syncRemoteShare(id);
        if (message.kind === 'screen-share') return;
      }
      if (peerRef.current) peerRef.current.handleSignal(message);
      else attempt.incoming.push(message);
    };
  }, [startCall, cleanupCall, onRemoteEnd, broadcastSignal, flushSignals, syncRemoteShare, userId, partnerId]);

  useEffect(() => {
    if (near && supported) {
      let current = true;
      queueMicrotask(() => {
        if (current && callStateRef.current === 'idle') void startCall();
      });
      return () => { current = false; };
    }

    manualEndedRef.current = false;
    if (attemptRef.current?.connected || attemptRef.current?.remoteId || callStateRef.current === 'error') return;
    if (callStateRef.current !== 'idle') cleanupCall();
  }, [near, supported, startCall, cleanupCall]);

  useEffect(() => {
    const onPageHide = ({ persisted }: PageTransitionEvent) => {
      if (persisted) return;
      notifyHangup();
      cleanupCall();
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [notifyHangup, cleanupCall]);

  return {
    supported,
    callState,
    localStream,
    remoteStream,
    localScreenStream,
    remoteScreenStream,
    screenShareSupported,
    screenSharePending,
    screenShareError,
    startShare,
    stopShare,
    micEnabled,
    cameraEnabled,
    error,
    deviceNotice,
    toggleMic,
    toggleCamera,
    endCall,
    retryCall: startCall,
  };
}
