import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../../lib/supabase';
import { PeerConnection } from '../webrtc/PeerConnection';
import type { CallState, SignalMessage } from '../webrtc/types';

interface UseCallOptions {
  coupleId: string | null;
  userId: string | null;
  partnerId: string | null;
  roomId: string | null;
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
  roomId,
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
  const [micEnabled, setMicEnabled] = useState(preferredMicEnabled);
  const [cameraEnabled, setCameraEnabled] = useState(preferredCameraEnabled);
  const [error, setError] = useState<string | null>(null);

  const callStateRef = useRef<CallState>(callState);
  const nearRef = useRef(near);
  const roomIdRef = useRef(roomId);
  const supportedRef = useRef(supported);

  const preferredMicEnabledRef = useRef(preferredMicEnabled);
  const preferredCameraEnabledRef = useRef(preferredCameraEnabled);

  const onMicPreferenceChangeRef = useRef(onMicPreferenceChange);
  const onCameraPreferenceChangeRef = useRef(onCameraPreferenceChange);

  const manualEndedRef = useRef(false);
  const attemptRef = useRef<AbortController | null>(null);

  const peerRef = useRef<PeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const joinedRef = useRef(false);

  const handlerRef = useRef<(message: SignalMessage) => void>(() => {});
  const pendingSignalsRef = useRef<SignalMessage[]>([]);
  const outgoingSignalsRef = useRef<SignalMessage[]>([]);
  const readyRoomRef = useRef<string | null>(null);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  useEffect(() => {
    nearRef.current = near;
  }, [near]);

  useEffect(() => {
    roomIdRef.current = roomId;
  }, [roomId]);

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

  const flushSignals = useCallback(() => {
    const channel = channelRef.current;
    if (!joinedRef.current || !channel || !userId) return;

    // Keep descriptions and ICE candidates until the partner's signaling
    // channel is ready. Room updates and call signals travel on separate topics.
    outgoingSignalsRef.current = outgoingSignalsRef.current.filter((message) => {
      if (message.kind !== 'call-start' && message.kind !== 'call-end' &&
          message.room !== readyRoomRef.current) return true;
      void channel.send({
        type: 'broadcast',
        event: 'signal',
        payload: { ...message, from: userId },
      });
      return false;
    });
  }, [userId]);

  const sendSignal = useCallback((message: SignalMessage) => {
    const room = roomIdRef.current;
    if (!room) return;
    outgoingSignalsRef.current.push({ ...message, room });
    flushSignals();
  }, [flushSignals]);

  const refreshLocalStream = useCallback(() => {
    if (localStreamRef.current) {
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
    }
  }, []);

  const cleanupCall = useCallback(() => {
    attemptRef.current?.abort();
    attemptRef.current = null;
    pendingSignalsRef.current = [];
    outgoingSignalsRef.current = [];
    readyRoomRef.current = null;

    const peer = peerRef.current;
    peerRef.current = null;
    peer?.close();

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    setLocalStream(null);
    setRemoteStream(null);

    // Restore UI state to saved preferences.
    setMicEnabled(preferredMicEnabledRef.current);
    setCameraEnabled(preferredCameraEnabledRef.current);

    callStateRef.current = 'idle';
    setCallState('idle');
  }, []);

  const endCall = useCallback(() => {
    manualEndedRef.current = true;
    cleanupCall();
    sendSignal({ kind: 'call-end' });
  }, [sendSignal, cleanupCall]);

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

      if (nearRef.current && !manualEndedRef.current) {
        sendSignal({ kind: 'call-start' });
      } else {
        flushSignals();
      }
    });

    return () => {
      joinedRef.current = false;
      channelRef.current = null;
      cleanupCall();
      void supabase.removeChannel(channel);
    };
  }, [coupleId, userId, partnerId, flushSignals, sendSignal, cleanupCall]);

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
    attemptRef.current = attempt;
    callStateRef.current = 'starting';
    setCallState('starting');
    sendSignal({ kind: 'call-start' });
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
          if (!attempt.signal.aborted) sendSignal(message);
        },
        onRemoteStream: (incomingStream) => {
          if (attempt.signal.aborted) return;
          setRemoteStream(new MediaStream(incomingStream.getTracks()));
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
        if (!message.room || message.room === roomIdRef.current) {
          await peer.handleSignal(message);
        }
      }
    } catch (err) {
      if (attempt.signal.aborted) return;
      cleanupCall();
      setError(getMediaErrorMessage(err));
      setCallState('error');
    }
  }, [coupleId, userId, partnerId, sendSignal, cleanupCall]);

  useEffect(() => {
    handlerRef.current = (message) => {
      const room = roomIdRef.current;
      if (!room || (message.room ? message.room !== room : !nearRef.current)) return;

      if (message.kind === 'call-end') {
        if (nearRef.current) {
          manualEndedRef.current = true;
          cleanupCall();
          onRemoteEnd();
        }
        return;
      }
      if (manualEndedRef.current) return;

      // A signal can arrive before the position update that puts us in the
      // same room. Keep it until our room state catches up.
      if (readyRoomRef.current !== room) {
        readyRoomRef.current = room;
        if (nearRef.current) sendSignal({ kind: 'call-start' });
      }
      if (message.kind === 'call-start') return;

      if (peerRef.current) {
        void peerRef.current.handleSignal(message);
      } else {
        pendingSignalsRef.current.push(message);
      }
    };
  }, [cleanupCall, onRemoteEnd, sendSignal]);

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
      if (peerRef.current) {
        sendSignal({ kind: 'call-end' });
        peerRef.current.close();
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [sendSignal]);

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
    micEnabled,
    cameraEnabled,
    error: !supported && near ? 'This browser does not support voice/video calls.' : error,
    toggleMic,
    toggleCamera,
    endCall,
  };
}