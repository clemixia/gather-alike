import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../../lib/supabase';
import { PeerConnection } from '../webrtc/PeerConnection';
import type { CallState, SignalMessage } from '../webrtc/types';
import { useScreenShare } from './useScreenShare';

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

function getMediaErrorMessage(error: unknown): string {
  if (!window.isSecureContext) {
    return 'Voice/video calls require HTTPS or localhost.';
  }

  if (error instanceof DOMException) {
    switch (error.name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
        return 'Permission denied. Please allow microphone/camera access.';
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return 'No microphone or camera found.';
      case 'NotReadableError':
      case 'TrackStartError':
        return 'Your microphone or camera is being used by another app.';
      case 'OverconstrainedError':
        return 'Your device does not support the requested media settings.';
      default:
        return error.message || 'Media error.';
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'Something went wrong while starting the call.';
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
  const supported =
    typeof window !== 'undefined' &&
    'RTCPeerConnection' in window &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  const [callState, setCallState] = useState<CallState>('idle');
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [remoteScreenStream, setRemoteScreenStream] = useState<MediaStream | null>(null);
  const [micEnabled, setMicEnabled] = useState(preferredMicEnabled);
  const [cameraEnabled, setCameraEnabled] = useState(preferredCameraEnabled);
  const [error, setError] = useState<string | null>(null);

  const callStateRef = useRef<CallState>(callState);
  const nearRef = useRef(near);
  const supportedRef = useRef(supported);

  const preferredMicEnabledRef = useRef(preferredMicEnabled);
  const preferredCameraEnabledRef = useRef(preferredCameraEnabled);

  const onMicPreferenceChangeRef = useRef(onMicPreferenceChange);
  const onCameraPreferenceChangeRef = useRef(onCameraPreferenceChange);

  const manualEndedRef = useRef(false);
  const attemptRef = useRef<{ id: string; controller: AbortController } | null>(null);

  const peerRef = useRef<PeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteMediaRef = useRef<{ mainId: string | null; screenId: string | null; screen: MediaStream | null }>({
    mainId: null, screenId: null, screen: null,
  });

  const channelRef = useRef<RealtimeChannel | null>(null);
  const joinedRef = useRef(false);

  const handlerRef = useRef<(message: SignalMessage) => void>(() => {});
  const pendingSignalsRef = useRef<SignalMessage[]>([]);
  const outgoingSignalsRef = useRef<SignalMessage[]>([]);
  const remoteCallIdRef = useRef<string | null>(null);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  useEffect(() => {
    nearRef.current = near;
  }, [near]);

  useEffect(() => {
    supportedRef.current = supported;
  }, [supported]);

  useEffect(() => {
    preferredMicEnabledRef.current = preferredMicEnabled;

    if (callStateRef.current === 'idle') {
      setMicEnabled(preferredMicEnabled);
    }
  }, [preferredMicEnabled]);

  useEffect(() => {
    preferredCameraEnabledRef.current = preferredCameraEnabled;

    if (callStateRef.current === 'idle') {
      setCameraEnabled(preferredCameraEnabled);
    }
  }, [preferredCameraEnabled]);

  useEffect(() => {
    onMicPreferenceChangeRef.current = onMicPreferenceChange;
  }, [onMicPreferenceChange]);

  useEffect(() => {
    onCameraPreferenceChangeRef.current = onCameraPreferenceChange;
  }, [onCameraPreferenceChange]);

  const broadcastSignal = useCallback((message: SignalMessage) => {
    if (!joinedRef.current || !channelRef.current || !userId) return;
    void channelRef.current.send({
      type: 'broadcast',
      event: 'signal',
      payload: { ...message, from: userId },
    });
  }, [userId]);

  const flushSignals = useCallback(() => {
    const attempt = attemptRef.current;
    const remoteId = remoteCallIdRef.current;
    if (!attempt || !remoteId || !joinedRef.current) return;

    for (const message of outgoingSignalsRef.current.splice(0)) {
      broadcastSignal({ ...message, callId: attempt.id, replyTo: remoteId });
    }
  }, [broadcastSignal]);

  const publishShare = useCallback((screenShareId: string | null) => {
    outgoingSignalsRef.current.push({ kind: 'screen-share', screenShareId });
    flushSignals();
  }, [flushSignals]);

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
    // The initial call establishes the microphone stream before either side shares a screen.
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
      broadcastSignal({
        kind: 'call-end',
        callId: attempt.id,
        replyTo: remoteCallIdRef.current ?? undefined,
      });
    }
  }, [broadcastSignal]);

  const refreshLocalStream = useCallback(() => {
    if (localStreamRef.current) {
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
    }
  }, []);

  const cleanupCall = useCallback(() => {
    attemptRef.current?.controller.abort();
    attemptRef.current = null;
    pendingSignalsRef.current = [];
    outgoingSignalsRef.current = [];
    remoteCallIdRef.current = null;
    resetShare();
    remoteMediaRef.current = { mainId: null, screenId: null, screen: null };

    const peer = peerRef.current;
    peerRef.current = null;
    peer?.close();

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    setLocalStream(null);
    setRemoteStream(null);
    setRemoteScreenStream(null);

    // Restore UI state to saved preferences.
    setMicEnabled(preferredMicEnabledRef.current);
    setCameraEnabled(preferredCameraEnabledRef.current);

    callStateRef.current = 'idle';
    setCallState('idle');
  }, [resetShare]);

  const endCall = useCallback(() => {
    manualEndedRef.current = true;
    notifyHangup();
    cleanupCall();
  }, [notifyHangup, cleanupCall]);

  useEffect(() => {
    if (!coupleId || !userId || !supabase) return;

    const channel = supabase.channel(`call:${coupleId}`, {
      config: {
        broadcast: { self: false, ack: false },
      },
    });

    channel.on('broadcast', { event: 'signal' }, ({ payload }) => {
      const message = payload as SignalMessage;
      if (message.from === partnerId) handlerRef.current(message);
    });

    channelRef.current = channel;
    channel.subscribe((status) => {
      if (channelRef.current !== channel) return;
      joinedRef.current = status === 'SUBSCRIBED';
      if (!joinedRef.current) return;

      const attempt = attemptRef.current;
      if (attempt && nearRef.current && !manualEndedRef.current) {
        broadcastSignal({ kind: 'call-start', callId: attempt.id });
        flushSignals();
      }
    });

    return () => {
      joinedRef.current = false;
      channelRef.current = null;
      cleanupCall();
      void supabase.removeChannel(channel);
    };
  }, [coupleId, userId, partnerId, flushSignals, broadcastSignal, cleanupCall]);

  const startCall = useCallback(async () => {
    if (
      !supportedRef.current ||
      !coupleId ||
      !userId ||
      !partnerId ||
      !nearRef.current ||
      manualEndedRef.current
    ) {
      return;
    }

    if (attemptRef.current || callStateRef.current !== 'idle') return;

    const attempt = new AbortController();
    const id = crypto.randomUUID();
    attemptRef.current = { id, controller: attempt };
    callStateRef.current = 'starting';
    setCallState('starting');
    broadcastSignal({ kind: 'call-start', callId: id });
    setError(null);

    try {
      const wantVideo = preferredCameraEnabledRef.current;

      let stream: MediaStream;
      let cameraFailed = false;

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: wantVideo,
        });
      } catch (firstError) {
        if (attempt.signal.aborted) return;
        // If camera failed, try audio-only.
        if (wantVideo) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: true,
              video: false,
            });

            cameraFailed = true;
          } catch (audioOnlyError) {
            if (attempt.signal.aborted) return;
            setError(getMediaErrorMessage(audioOnlyError));
            setCallState('error');
            return;
          }
        } else {
          setError(getMediaErrorMessage(firstError));
          setCallState('error');
          return;
        }
      }

      if (attempt.signal.aborted) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      if (cameraFailed) {
        setError('Camera unavailable. Continuing with microphone only.');
        onCameraPreferenceChangeRef.current(false);
      }

      localStreamRef.current = stream;
      setLocalStream(stream);

      // Apply saved mic preference immediately.
      const audioTrack = stream.getAudioTracks()[0];

      if (audioTrack) {
        audioTrack.enabled = preferredMicEnabledRef.current;
      }

      setMicEnabled(preferredMicEnabledRef.current);

      const hasVideoTrack = stream.getVideoTracks().length > 0;
      setCameraEnabled(hasVideoTrack);

      // Deterministic polite/impolite peer for perfect negotiation.
      const polite = userId > partnerId;

      const peer = new PeerConnection({
        polite,
        onSignal: (message) => {
          if (attempt.signal.aborted) return;
          outgoingSignalsRef.current.push(message.kind === 'description'
            ? { ...message, screenShareId: getShareId() }
            : message);
          flushSignals();
        },
        onRemoteStream: (incomingStream) => {
          if (attempt.signal.aborted) return;
          receiveRemoteStream(incomingStream);
        },
        onConnectionStateChange: (state) => {
          if (attempt.signal.aborted) return;
          if (state === 'connected') {
            setCallState('connected');
          }

          if (state === 'failed') {
            setError('Call connection failed.');
            cleanupCall();
          }
        },
      });

      peerRef.current = peer;

      stream.getTracks().forEach((track) => {
        peer.addTrack(track, stream);
      });

      setCallState('connecting');

      // Process signaling messages that arrived before the peer existed.
      const pending = pendingSignalsRef.current.splice(
        0,
        pendingSignalsRef.current.length
      );

      for (const message of pending) {
        if (attempt.signal.aborted) break;
        await peer.handleSignal(message);
      }
    } catch (err) {
      if (attempt.signal.aborted) return;
      cleanupCall();
      setError(getMediaErrorMessage(err));
      setCallState('error');
    }
  }, [coupleId, userId, partnerId, broadcastSignal, flushSignals, cleanupCall, getShareId, receiveRemoteStream]);

  useEffect(() => {
    handlerRef.current = (message) => {
      const attempt = attemptRef.current;
      if (!nearRef.current || manualEndedRef.current || !message.callId) return;

      if (message.kind === 'call-end') {
        const matches = message.replyTo
          ? message.replyTo === attempt?.id
          : !remoteCallIdRef.current || message.callId === remoteCallIdRef.current;
        if (matches) {
          manualEndedRef.current = true;
          cleanupCall();
          onRemoteEnd();
        }
        return;
      }

      if (!attempt) return;

      // Proximity updates and signaling are independent. Exchange attempt IDs
      // before sending media signals so they never target a peer that is still
      // out of range or an earlier call after a quick exit and re-entry.
      if (message.kind === 'call-start') {
        if (!message.replyTo) {
          broadcastSignal({ kind: 'call-start', callId: attempt.id, replyTo: message.callId });
        } else if (message.replyTo === attempt.id && remoteCallIdRef.current !== message.callId) {
          remoteCallIdRef.current = message.callId;
          broadcastSignal({ kind: 'call-start', callId: attempt.id, replyTo: message.callId });
          flushSignals();
        }
        return;
      }

      if (message.replyTo !== attempt.id || message.callId !== remoteCallIdRef.current) return;
      if (message.kind === 'screen-share' || message.kind === 'description') {
        const id = message.screenShareId;
        if (id === null || typeof id === 'string') syncRemoteShare(id);
        if (message.kind === 'screen-share') return;
      }
      if (peerRef.current) {
        void peerRef.current.handleSignal(message);
      } else {
        pendingSignalsRef.current.push(message);
      }
    };
  }, [cleanupCall, onRemoteEnd, broadcastSignal, flushSignals, syncRemoteShare]);

  useEffect(() => {
    if (near && supported) {
      let current = true;
      queueMicrotask(() => {
        if (current) void startCall();
      });
      return () => { current = false; };
    }

    manualEndedRef.current = false;
    if (callStateRef.current !== 'idle') cleanupCall();
  }, [near, supported, startCall, cleanupCall]);

  // Cleanup on page unload.
  useEffect(() => {
    const handleBeforeUnload = () => {
      notifyHangup();
      resetShare();
      peerRef.current?.close();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [notifyHangup, resetShare]);

  const toggleMic = useCallback(() => {
    const track = localStreamRef.current?.getAudioTracks()[0];

    if (!track) return;

    const next = !track.enabled;
    track.enabled = next;

    setMicEnabled(next);
    onMicPreferenceChangeRef.current(next);
    refreshLocalStream();
  }, [refreshLocalStream]);

  const toggleCamera = useCallback(async () => {
    const stream = localStreamRef.current;
    const peer = peerRef.current;

    if (!stream || !peer) return;

    const existingVideoTrack = stream.getVideoTracks()[0];

    if (existingVideoTrack && existingVideoTrack.readyState === 'live') {
      const next = !existingVideoTrack.enabled;
      existingVideoTrack.enabled = next;

      setCameraEnabled(next);
      onCameraPreferenceChangeRef.current(next);
      refreshLocalStream();

      return;
    }

    if (existingVideoTrack) {
      stream.removeTrack(existingVideoTrack);
    }

    try {
      const videoStream = await navigator.mediaDevices.getUserMedia({
        video: true,
      });

      const videoTrack = videoStream.getVideoTracks()[0];
      if (peerRef.current !== peer) {
        videoTrack.stop();
        return;
      }

      stream.addTrack(videoTrack);
      peer.addTrack(videoTrack, stream);

      setCameraEnabled(true);
      onCameraPreferenceChangeRef.current(true);
      refreshLocalStream();
    } catch (err) {
      if (peerRef.current !== peer) return;
      setError(getMediaErrorMessage(err));
      setCameraEnabled(false);
      onCameraPreferenceChangeRef.current(false);
    }
  }, [refreshLocalStream]);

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
    error: !supported && near ? 'This browser does not support voice/video calls.' : error,
    toggleMic,
    toggleCamera,
    endCall,
  };
}
