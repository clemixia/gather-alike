interface CallAudioSession extends EventTarget {
  type: string;
  readonly state: 'active' | 'inactive' | 'interrupted';
}

export function getCallAudioSession() {
  return (navigator as Navigator & { audioSession?: CallAudioSession }).audioSession;
}

export function configureCallAudio() {
  const session = getCallAudioSession();
  if (!session) return;
  try {
    const previousType = session.type;
    session.type = 'play-and-record';
    return () => {
      try {
        if (session.type === 'play-and-record') session.type = previousType;
      } catch {
        // The browser may have already deactivated the session.
      }
    };
  } catch {
    // WebRTC can still use the browser's default audio routing.
  }
}
