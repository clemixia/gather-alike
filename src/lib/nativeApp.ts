type NativeMessage = { action: string; [key: string]: unknown };

export function nativeApp() {
  if (typeof window === 'undefined') return;
  return (window as Window & {
    webkit?: { messageHandlers?: { tinyHome?: { postMessage: (message: NativeMessage) => void } } };
  }).webkit?.messageHandlers?.tinyHome;
}

export interface NativeCallEvent {
  id: string;
  state?: RTCPeerConnectionState;
  micEnabled?: boolean;
  localSpeaking?: boolean;
  partnerSpeaking?: boolean;
  notice?: string;
  ended?: 'manual' | 'out-of-range';
}

export const NATIVE_CALL_EVENT = 'tiny-home-native-call';
export const NATIVE_AUTH_REDIRECT = 'ourtinyhome://auth/callback';

export function openNativeLogin(url: string) {
  const bridge = nativeApp();
  if (!bridge) return Promise.reject(new Error('Native sign-in is unavailable.'));
  return new Promise<string>((resolve, reject) => {
    const eventName = 'tiny-home-native-login';
    const complete = (event: Event) => {
      const { code, error } = (event as CustomEvent<{ code?: string; error?: string }>).detail;
      if (code) resolve(code);
      else reject(new Error(error || 'Google sign-in was cancelled.'));
    };
    window.addEventListener(eventName, complete, { once: true });
    try {
      bridge.postMessage({ action: 'login', url });
    } catch (error) {
      window.removeEventListener(eventName, complete);
      reject(error);
    }
  });
}
