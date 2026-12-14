import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../../lib/supabase';
import { nativeApp, NATIVE_CALL_EVENT, type NativeCallEvent } from '../../../lib/nativeApp';
import { configureCallAudio, getCallAudioSession } from '../webrtc/audioSession';
import { loadCallIceServers, type CallIceConfiguration } from '../webrtc/iceServers';
import { PeerConnection } from '../webrtc/PeerConnection';
import type { CallState, SignalMessage } from '../webrtc/types';
import { useCallDevices } from './useCallDevices';
import { useScreenShare } from './useScreenShare';

const SIGNAL_INTERVAL = 1_500;
const CONNECT_TIMEOUT = 40_000;
const RECOVERY_TIMEOUT = 30_000;
const ICE_RETRY_INTERVAL = 6_000;
const INITIAL_ICE_RETRY_DELAY = 12_000;
const MICROPHONE_RESUME_DELAY = 1_200;

interface UseCallOptions {
  coupleId: string | null;
  userId: string | null;
  partnerId: string | null;
  accessToken?: string;
  near: boolean;
  outOfRange: boolean;
  inSameRoom: boolean;
  onRoomCallConnected: () => void;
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
  localVoiceMode: NonNullable<SignalMessage['voiceMode']>;
  voice?: 'native' | 'browser';
  prepareMedia?: (remoteVoiceMode: SignalMessage['voiceMode']) => void;
  remoteVoiceMode?: SignalMessage['voiceMode'];
  reportConnection?: (state: RTCPeerConnectionState) => void;
  deadline: number;
  nextIceRetry: number;
  initialIceRetryAt: number | null;
  timer?: number;
  connected: boolean;
  localBackground: boolean;
  partnerBackground: boolean;
  resumeRecovery?: () => void;
  restoreAudioSession?: () => void;
  sending: boolean;
  incoming: SignalMessage[];
  outgoing: SignalMessage[];
}

export function useCall({
  coupleId,
  userId,
  partnerId,
  accessToken,
  near,
  outOfRange,
  inSameRoom,
  onRoomCallConnected,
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
  const [remoteVoiceStream, setRemoteVoiceStream] = useState<MediaStream | null>(null);
  const [nativeMedia, setNativeMedia] = useState<NativeCallEvent | null>(null);
  const [remoteScreenStream, setRemoteScreenStream] = useState<MediaStream | null>(null);

  const callStateRef = useRef<CallState>('idle');
  const nearRef = useRef(near);
  const inSameRoomRef = useRef(inSameRoom);
  const accessTokenRef = useRef(accessToken);
  const preferencesRef = useRef({ mic: preferredMicEnabled, camera: preferredCameraEnabled });
  const endedByRef = useRef<'manual' | 'out-of-range' | null>(null);
  const attemptRef = useRef<CallAttempt | null>(null);
  const previousRemoteIdRef = useRef<string | null>(null);
  const peerRef = useRef<PeerConnection | null>(null);
  const voicePeerRef = useRef<PeerConnection | null>(null);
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
    toggleMic: toggleWebMic,
    toggleCamera,
    recoverMicrophone,
    micEnabled,
    cameraEnabled,
    deviceNotice,
  } = useCallDevices(peerRef, voicePeerRef, onMicPreferenceChange, onCameraPreferenceChange);

  useEffect(() => {
    nearRef.current = near;
    inSameRoomRef.current = inSameRoom;
  }, [near, inSameRoom]);
  useEffect(() => {
    accessTokenRef.current = accessToken;
    const attempt = attemptRef.current;
    if (attempt?.voice === 'native' && accessToken) {
      nativeApp()?.postMessage({ action: 'token', id: attempt.id, accessToken });
    }
  }, [accessToken]);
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

  const sendCallStart = useCallback((attempt: CallAttempt, replyTo?: string) => {
    void broadcastSignal({
      kind: 'call-start', callId: attempt.id, replyTo, voiceMode: attempt.localVoiceMode,
    });
  }, [broadcastSignal]);

  const publishVisibility = useCallback(() => {
    const attempt = attemptRef.current;
    if (!attempt?.connected || !attempt.remoteId) return;
    void broadcastSignal({
      kind: 'call-visibility',
      callId: attempt.id,
      replyTo: attempt.remoteId,
      background: document.hidden,
    });
  }, [broadcastSignal]);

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

  const notifyHangup = useCallback((endReason?: SignalMessage['endReason']) => {
    const attempt = attemptRef.current;
    if (attempt) {
      if (attempt.voice === 'native') {
        nativeApp()?.postMessage({ action: 'hangup', id: attempt.id, endReason: endReason ?? 'manual' });
      }
      voicePeerRef.current?.sendHangup(endReason);
      void broadcastSignal({
        kind: 'call-end',
        callId: attempt.id,
        replyTo: attempt.remoteId ?? undefined,
        endReason,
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
      if (attempt.voice === 'native') nativeApp()?.postMessage({ action: 'stop', id: attempt.id });
    }
    resetShare();
    resetDevices();
    attempt?.restoreAudioSession?.();
    remoteMediaRef.current = { mainId: null, screenId: null, screen: null };
    const peer = peerRef.current;
    peerRef.current = null;
    peer?.close();
    const voice = voicePeerRef.current;
    voicePeerRef.current = null;
    voice?.close();
    setNativeMedia(null);
    setRemoteVoiceStream(null);
    setRemoteStream(null);
    setRemoteScreenStream(null);
    updateState(state);
    if (state === 'idle') setError(null);
  }, [resetShare, resetDevices, updateState]);

  const endCall = useCallback(() => {
    endedByRef.current = (attemptRef.current || callStateRef.current === 'error') && nearRef.current ? 'manual' : null;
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
        if (!attempt.remoteId) sendCallStart(attempt);
        void flushSignals();
        publishVisibility();
      }
    });

    return () => {
      notifyHangup();
      joinedRef.current = false;
      channelRef.current = null;
      cleanupCall();
      endedByRef.current = null;
      previousRemoteIdRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [coupleId, userId, partnerId, flushSignals, sendCallStart, cleanupCall, notifyHangup, publishVisibility]);

  const startCall = useCallback(async () => {
    if (!supported || !coupleId || !userId || !partnerId || !nearRef.current ||
      endedByRef.current || attemptRef.current) return;

    const startedInRoom = inSameRoomRef.current;
    const polite = userId > partnerId;
    const attempt: CallAttempt = {
      id: crypto.randomUUID(),
      controller: new AbortController(),
      remoteId: null,
      localVoiceMode: nativeApp() && accessTokenRef.current ? 'native' : 'browser',
      deadline: performance.now() + CONNECT_TIMEOUT,
      nextIceRetry: performance.now() + ICE_RETRY_INTERVAL,
      initialIceRetryAt: null,
      connected: false,
      localBackground: document.hidden,
      partnerBackground: false,
      sending: false,
      incoming: [],
      outgoing: [],
    };
    attemptRef.current = attempt;
    updateState('starting');
    setError(null);
    const { signal } = attempt.controller;
    let relay: CallIceConfiguration['relay'] = 'unavailable';

    const fail = (message: string) => {
      cleanupCall('error');
      setError(message);
    };

    const tick = () => {
      if (signal.aborted) return;
      const now = performance.now();
      const voice = voicePeerRef.current;
      const peer = voice ?? peerRef.current;
      // A suspended page may run no timers at all. Leave an established call
      // available for ICE recovery when either person opens the app again.
      const waitingForForeground = attempt.connected && (attempt.localBackground || attempt.partnerBackground);
      if (!waitingForForeground && now >= attempt.deadline) {
        if (attempt.connected) {
          fail('The call disconnected. Try again when your partner is nearby.');
        } else if (!attempt.remoteId) {
          fail('Your partner didn’t respond to the call. Reopen the app on both devices and try again.');
        } else if (attempt.initialIceRetryAt === null) {
          fail('The browsers couldn’t finish setting up the call. Reopen the app on both devices and try again.');
        } else if (relay !== 'ready') {
          fail(relay === 'unconfigured'
            ? 'The devices couldn’t connect directly. This deployment needs a call relay.'
            : 'The devices couldn’t connect directly and the call relay was unavailable. Try again or switch networks.');
        } else {
          fail('The devices couldn’t establish a call, even with a relay available. Try again or switch networks.');
        }
        return;
      }
      if (!attempt.remoteId) {
        sendCallStart(attempt);
      }
      void flushSignals();

      const ice = peer?.pc.iceConnectionState;
      const negotiating = Boolean(peer?.pc.remoteDescription) && peer?.pc.signalingState === 'stable';
      if (negotiating && !attempt.connected) attempt.initialIceRetryAt ??= now + INITIAL_ICE_RETRY_DELAY;
      const initialIceStalled = !attempt.connected && attempt.initialIceRetryAt !== null &&
        now >= attempt.initialIceRetryAt;
      const needsRestart = initialIceStalled ||
        (attempt.voice !== 'native' && callStateRef.current === 'reconnecting') || ice === 'failed' || ice === 'disconnected';
      if (!peer || now < attempt.nextIceRetry) return;
      attempt.nextIceRetry = now + ICE_RETRY_INTERVAL;
      const videoPeer = voice ? peerRef.current : null;
      if (videoPeer?.pc.iceConnectionState === 'failed' || videoPeer?.pc.iceConnectionState === 'disconnected') {
        if (polite) queueSignal({ kind: 'ice-restart' });
        else videoPeer.restartIce();
      } else if (videoPeer?.pc.signalingState === 'have-local-offer') {
        videoPeer.resendOffer();
      }
      if (peer.pc.signalingState === 'have-local-offer') peer.resendOffer();
      else if (negotiating && needsRestart) {
        attempt.initialIceRetryAt = Infinity;
        if (polite && !voice) queueSignal({ kind: 'ice-restart' });
        else peer.restartIce();
      }
    };
    attempt.resumeRecovery = () => {
      if (callStateRef.current === 'reconnecting') {
        attempt.deadline = performance.now() + RECOVERY_TIMEOUT;
        attempt.nextIceRetry = performance.now();
        tick();
      }
    };
    attempt.timer = window.setInterval(tick, SIGNAL_INTERVAL);
    tick();

    try {
      const config = await loadCallIceServers(accessTokenRef.current, signal);
      relay = config.relay;
      if (signal.aborted) return;
      const reportConnection = (state: RTCPeerConnectionState) => {
        if (signal.aborted) return;
        if (state === 'connected') {
          const firstConnection = !attempt.connected;
          attempt.connected = true;
          attempt.deadline = Infinity;
          updateState('connected');
          if (firstConnection) {
            publishVisibility();
            if (startedInRoom && inSameRoomRef.current) onRoomCallConnected();
          }
        } else if (state === 'closed') {
          fail('The call disconnected. Try again when your partner is nearby.');
        } else if ((state === 'disconnected' || state === 'failed') &&
          attempt.connected && callStateRef.current !== 'reconnecting') {
          attempt.deadline = performance.now() + RECOVERY_TIMEOUT;
          attempt.nextIceRetry = performance.now() + SIGNAL_INTERVAL;
          updateState('reconnecting');
        }
      };
      attempt.reportConnection = reportConnection;

      attempt.prepareMedia = (remoteMode) => {
        if (signal.aborted || !attempt.remoteId) return;
        attempt.prepareMedia = undefined;
        try {
          const { mic, camera } = preferencesRef.current;
          const useSeparateVoice = Boolean(remoteMode && (attempt.localVoiceMode === 'native' || remoteMode === 'native'));
          attempt.voice = useSeparateVoice ? attempt.localVoiceMode : undefined;
          if (attempt.voice !== 'native') attempt.restoreAudioSession = configureCallAudio();

          const peer = new PeerConnection({
            polite,
            iceServers: config.iceServers,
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
              if (!useSeparateVoice) reportConnection(state);
            },
          });
          peerRef.current = peer;
          if (attempt.voice === 'browser') {
            voicePeerRef.current = new PeerConnection({
              polite: false,
              audioOnly: true,
              iceServers: config.iceServers,
              onSignal: (message) => {
                if (!signal.aborted) queueSignal({ ...message, transport: 'voice' });
              },
              onRemoteStream: (stream) => { if (!signal.aborted) setRemoteVoiceStream(stream); },
              onConnectionStateChange: reportConnection,
              onRemoteHangup: (endReason) => {
                if (!signal.aborted) handlerRef.current({
                  kind: 'call-end', callId: attempt.remoteId ?? undefined, replyTo: attempt.id, endReason,
                });
              },
            });
          } else if (attempt.voice === 'native') {
            setNativeMedia({ id: attempt.id, micEnabled: false });
            nativeApp()?.postMessage({
              action: 'start',
              id: attempt.id,
              remoteId: attempt.remoteId,
              coupleId,
              userId,
              partnerId,
              polite: remoteMode === 'browser' || polite,
              mic,
              iceServers: config.iceServers,
              supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
              supabaseKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
              accessToken: accessTokenRef.current,
            });
          }
          beginDevices(mic && attempt.voice !== 'native', camera);
          updateState('connecting');
          for (const message of attempt.incoming.splice(0)) {
            if (message.transport === 'voice') {
              if (message.kind === 'voice-ready') voicePeerRef.current?.resendOffer();
              else voicePeerRef.current?.handleSignal(message);
            } else peer.handleSignal(message);
          }
        } catch {
          fail('Couldn’t start the call. Try again when your partner is nearby.');
        }
      };
      if (attempt.remoteId) attempt.prepareMedia(attempt.remoteVoiceMode);
    } catch {
      if (!signal.aborted) fail('Couldn’t start the call. Try again or reopen your home in a browser with WebRTC support.');
    }
  }, [
    supported, coupleId, userId, partnerId, sendCallStart, flushSignals, queueSignal, cleanupCall,
    updateState, localStreamRef, getShareId, receiveRemoteStream, beginDevices, publishVisibility, onRoomCallConnected,
  ]);

  useEffect(() => {
    handlerRef.current = (message) => {
      let attempt = attemptRef.current;
      const remoteId = message.callId;
      if (!remoteId || endedByRef.current === 'manual') return;

      // Signaling may arrive before movement. A fresh attempt from a nearby partner
      // can resume after a timeout or a range hangup even if we missed their departure.
      if (!attempt && nearRef.current && (callStateRef.current === 'error' || endedByRef.current === 'out-of-range') &&
        message.kind === 'call-start' && !message.replyTo && remoteId !== previousRemoteIdRef.current) {
        endedByRef.current = null;
        void startCall();
        attempt = attemptRef.current;
      }
      if (!attempt) return;

      if (message.kind === 'call-start') {
        if (attempt.remoteId && attempt.remoteId !== remoteId) return;
        if (!message.replyTo) {
          sendCallStart(attempt, remoteId);
        } else if (message.replyTo === attempt.id && !attempt.remoteId) {
          attempt.remoteId = remoteId;
          attempt.remoteVoiceMode = message.voiceMode;
          attempt.prepareMedia?.(message.voiceMode);
          sendCallStart(attempt, remoteId);
          void flushSignals();
        }
        return;
      }

      if (attempt.remoteId && attempt.remoteId !== remoteId) return;
      if (message.kind === 'call-end' &&
        (message.replyTo === attempt.id || (!message.replyTo && attempt.remoteId === remoteId))) {
        const reason = message.endReason === 'out-of-range' ? 'out-of-range' : 'manual';
        endedByRef.current = nearRef.current ? reason : null;
        cleanupCall();
        previousRemoteIdRef.current = remoteId;
        if (reason === 'manual') onRemoteEnd();
        return;
      }

      if (message.replyTo !== attempt.id || remoteId !== attempt.remoteId) return;
      if (message.transport === 'voice') {
        const voice = voicePeerRef.current;
        if (!peerRef.current) attempt.incoming.push(message);
        else if (message.kind === 'voice-ready') voice?.resendOffer();
        else if (message.kind === 'ice-restart') voice?.restartIce();
        else voice?.handleSignal(message);
        return;
      }
      if (message.kind === 'call-visibility') {
        if (typeof message.background === 'boolean' && attempt.partnerBackground !== message.background) {
          attempt.partnerBackground = message.background;
          if (!message.background) attempt.resumeRecovery?.();
        }
        return;
      }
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
  }, [startCall, cleanupCall, onRemoteEnd, sendCallStart, flushSignals, syncRemoteShare, userId, partnerId]);

  useEffect(() => {
    if (outOfRange) {
      endedByRef.current = null;
      if (callStateRef.current !== 'idle') {
        notifyHangup('out-of-range');
        cleanupCall();
      }
      return;
    }

    if (near && supported) {
      let current = true;
      queueMicrotask(() => {
        if (current && callStateRef.current === 'idle') void startCall();
      });
      return () => { current = false; };
    }

    endedByRef.current = null;
    if (attemptRef.current?.connected || attemptRef.current?.remoteId || callStateRef.current === 'error') return;
    if (callStateRef.current !== 'idle') cleanupCall();
  }, [near, outOfRange, supported, startCall, notifyHangup, cleanupCall]);

  useEffect(() => {
    const audioSession = getCallAudioSession();
    let micTimer: number | undefined;
    const scheduleMicrophoneRecovery = () => {
      window.clearTimeout(micTimer);
      const attempt = attemptRef.current;
      if (document.hidden || !attempt?.connected || attempt.voice === 'native' || audioSession?.state === 'interrupted') return;
      micTimer = window.setTimeout(() => {
        if (attemptRef.current === attempt && !document.hidden && preferencesRef.current.mic) recoverMicrophone();
      }, MICROPHONE_RESUME_DELAY);
    };
    const resumeCall = () => {
      const attempt = attemptRef.current;
      if (!attempt) return;
      attempt.localBackground = document.hidden;
      publishVisibility();
      if (!document.hidden) {
        attempt.resumeRecovery?.();
        if (attempt.voice === 'native') nativeApp()?.postMessage({ action: 'sync', id: attempt.id });
      }
      scheduleMicrophoneRecovery();
    };
    document.addEventListener('visibilitychange', resumeCall);
    window.addEventListener('pageshow', resumeCall);
    window.addEventListener('online', resumeCall);
    audioSession?.addEventListener('statechange', scheduleMicrophoneRecovery);
    return () => {
      window.clearTimeout(micTimer);
      document.removeEventListener('visibilitychange', resumeCall);
      window.removeEventListener('pageshow', resumeCall);
      window.removeEventListener('online', resumeCall);
      audioSession?.removeEventListener('statechange', scheduleMicrophoneRecovery);
    };
  }, [publishVisibility, recoverMicrophone]);

  useEffect(() => {
    const onNativeCall = (event: Event) => {
      const message = (event as CustomEvent<NativeCallEvent>).detail;
      const attempt = attemptRef.current;
      if (attempt?.voice !== 'native' || attempt.id !== message?.id) return;
      if (message.ended) {
        endedByRef.current = message.ended;
        cleanupCall();
        if (message.ended === 'manual') onRemoteEnd();
      } else {
        setNativeMedia(message);
        if (message.state) attempt.reportConnection?.(message.state);
      }
    };
    window.addEventListener(NATIVE_CALL_EVENT, onNativeCall);
    return () => window.removeEventListener(NATIVE_CALL_EVENT, onNativeCall);
  }, [cleanupCall, onRemoteEnd]);

  const toggleMic = useCallback(async () => {
    const attempt = attemptRef.current;
    if (attempt?.voice === 'native') {
      const enabled = !nativeMedia?.micEnabled;
      nativeApp()?.postMessage({ action: 'mic', id: attempt.id, enabled });
      onMicPreferenceChange(enabled);
    } else {
      await toggleWebMic();
    }
  }, [nativeMedia?.micEnabled, onMicPreferenceChange, toggleWebMic]);

  return {
    supported,
    callState,
    localStream,
    remoteStream,
    remoteVoiceStream,
    nativeMedia,
    localScreenStream,
    remoteScreenStream,
    screenShareSupported,
    screenSharePending,
    screenShareError,
    startShare,
    stopShare,
    micEnabled: nativeMedia?.micEnabled ?? micEnabled,
    cameraEnabled,
    error,
    deviceNotice: [deviceNotice, nativeMedia?.notice].filter(Boolean).join(' '),
    toggleMic,
    toggleCamera,
    endCall,
    retryCall: startCall,
  };
}
