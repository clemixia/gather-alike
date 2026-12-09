import { useCallback, useRef, useState, type RefObject } from 'react';
import type { PeerConnection } from '../webrtc/PeerConnection';

type Device = 'audio' | 'video';
type DeviceNotices = Partial<Record<Device, string>>;

function deviceError(device: Device, cause: unknown) {
  const name = device === 'audio' ? 'microphone' : 'camera';
  if (!window.isSecureContext) return 'Microphone and camera access require HTTPS or localhost.';
  if (typeof navigator.mediaDevices?.getUserMedia !== 'function') {
    return `This browser cannot access your ${name}.`;
  }

  switch (cause instanceof DOMException || cause instanceof Error ? cause.name : '') {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return `Allow ${name} access in your browser settings, then try the ${name} button again.`;
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return `No ${name} found. Connect one and try the ${name} button again.`;
    default:
      return `Couldn’t use your ${name}. Check the device and try the ${name} button again.`;
  }
}

export function useCallDevices(
  peerRef: RefObject<PeerConnection | null>,
  voicePeerRef: RefObject<PeerConnection | null>,
  onMicPreferenceChange: (enabled: boolean) => void,
  onCameraPreferenceChange: (enabled: boolean) => void,
) {
  const streamRef = useRef<MediaStream | null>(null);
  const pending = useRef(new Set<Device>());
  const hadMicrophone = useRef(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [notices, setNotices] = useState<DeviceNotices>({});

  const refreshPreview = useCallback(() => {
    setStream(streamRef.current ? new MediaStream(streamRef.current.getTracks()) : null);
  }, []);

  const capture = useCallback(async (device: Device, interruptedTrack?: MediaStreamTrack) => {
    const peer = (device === 'audio' ? voicePeerRef.current : null) ?? peerRef.current;
    const local = streamRef.current;
    if (!peer || !local || pending.current.has(device)) return false;

    pending.current.add(device);
    setNotices((previous) => ({ ...previous, [device]: undefined }));

    let track: MediaStreamTrack | undefined;
    try {
      const result = await navigator.mediaDevices.getUserMedia({ [device]: true });
      track = result.getTracks().find((item) => item.kind === device && item.readyState === 'live');
      for (const item of result.getTracks()) {
        if (item !== track || streamRef.current !== local) item.stop();
      }
      if (streamRef.current !== local) return false;
      if (!track) throw new DOMException('Missing media track', 'NotFoundError');

      if (interruptedTrack && !interruptedTrack.enabled) {
        track.stop();
        return false;
      }
      const previousSender = interruptedTrack && peer.pc.getSenders().find((item) => item.track === interruptedTrack);
      if (previousSender) {
        // Restore an interrupted microphone on the existing audio sender.
        track.enabled = false;
        await previousSender.replaceTrack(track);
        if (streamRef.current !== local) {
          track.stop();
          return false;
        }
        track.enabled = interruptedTrack.enabled;
        local.removeTrack(interruptedTrack);
        interruptedTrack.stop();
      }
      const sender = previousSender || peer.addTrack(track, local);
      local.addTrack(track);
      if (device === 'audio') hadMicrophone.current = true;
      const attachedTrack = track;
      track.addEventListener('ended', () => {
        if (streamRef.current !== local || !local.getTracks().includes(attachedTrack)) return;
        local.removeTrack(attachedTrack);
        if (sender.track === attachedTrack) peer.removeTrack(sender);
        refreshPreview();
        setNotices((previous) => ({
          ...previous, [device]: deviceError(device, new DOMException('Track ended', 'NotFoundError')),
        }));
      }, { once: true });
      refreshPreview();
      return true;
    } catch (cause) {
      track?.stop();
      if (streamRef.current === local) {
        setNotices((previous) => ({ ...previous, [device]: deviceError(device, cause) }));
      }
      return false;
    } finally {
      if (streamRef.current === local) pending.current.delete(device);
    }
  }, [peerRef, voicePeerRef, refreshPreview]);

  const beginDevices = useCallback((audio: boolean, video: boolean) => {
    streamRef.current = new MediaStream();
    refreshPreview();
    if (audio) void capture('audio');
    if (video) void capture('video');
  }, [capture, refreshPreview]);

  const resetDevices = useCallback(() => {
    const local = streamRef.current;
    streamRef.current = null;
    pending.current.clear();
    hadMicrophone.current = false;
    local?.getTracks().forEach((track) => track.stop());
    setStream(null);
    setNotices({});
  }, []);

  const toggle = useCallback(async (device: Device) => {
    const local = streamRef.current;
    if (!local) return;
    const updatePreference = device === 'audio' ? onMicPreferenceChange : onCameraPreferenceChange;
    const track = local.getTracks().find((item) => item.kind === device && item.readyState === 'live');
    if (track) {
      track.enabled = !track.enabled;
      updatePreference(track.enabled);
      refreshPreview();
    } else if (await capture(device) && streamRef.current === local) {
      updatePreference(true);
    }
  }, [capture, onMicPreferenceChange, onCameraPreferenceChange, refreshPreview]);
  const toggleMic = useCallback(() => toggle('audio'), [toggle]);
  const toggleCamera = useCallback(() => toggle('video'), [toggle]);

  const recoverMicrophone = useCallback(() => {
    if (!hadMicrophone.current) return;
    const track = streamRef.current?.getAudioTracks().find((item) => item.readyState === 'live');
    if (!track || (track.enabled && track.muted)) void capture('audio', track);
  }, [capture]);

  return {
    stream,
    streamRef,
    beginDevices,
    resetDevices,
    toggleMic,
    toggleCamera,
    recoverMicrophone,
    micEnabled: Boolean(stream?.getAudioTracks().some((track) => track.enabled)),
    cameraEnabled: Boolean(stream?.getVideoTracks().some((track) => track.enabled)),
    deviceNotice: [notices.audio, notices.video].filter(Boolean).join(' '),
  };
}
