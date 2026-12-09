type NativeMessage = { action: string; [key: string]: unknown };

interface AndroidBridge {
  postMessage: (message: string) => void;
  onmessage: ((event: MessageEvent<string>) => void) | null;
}

interface NativeWindow extends Window {
  webkit?: { messageHandlers?: { tinyHome?: { postMessage: (message: NativeMessage) => void } } };
  tinyHomeAndroid?: AndroidBridge;
}

const NATIVE_LOGIN_EVENT = 'tiny-home-native-login';
export const ANDROID_VERSION_EVENT = 'tiny-home-android-version';
const androidBridges = new WeakSet<AndroidBridge>();

export function isNativeAndroid() {
  return typeof window !== 'undefined' && Boolean((window as NativeWindow).tinyHomeAndroid);
}

export function nativeApp() {
  if (typeof window === 'undefined') return;
  const host = window as NativeWindow;
  const android = host.tinyHomeAndroid;
  if (!android) return host.webkit?.messageHandlers?.tinyHome;
  if (!androidBridges.has(android)) {
    android.onmessage = ({ data }) => {
      try {
        const { event, detail } = JSON.parse(data);
        if (event === NATIVE_CALL_EVENT || event === NATIVE_LOGIN_EVENT || event === ANDROID_VERSION_EVENT) {
          window.dispatchEvent(new CustomEvent(event, { detail }));
        }
      } catch {
        // Ignore malformed messages from the native host.
      }
    };
    androidBridges.add(android);
  }
  return { postMessage: (message: NativeMessage) => android.postMessage(JSON.stringify(message)) };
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
    const complete = (event: Event) => {
      const { code, error } = (event as CustomEvent<{ code?: string; error?: string }>).detail;
      if (code) resolve(code);
      else reject(new Error(error || 'Google sign-in was cancelled.'));
    };
    window.addEventListener(NATIVE_LOGIN_EVENT, complete, { once: true });
    try {
      bridge.postMessage({ action: 'login', url });
    } catch (error) {
      window.removeEventListener(NATIVE_LOGIN_EVENT, complete);
      reject(error);
    }
  });
}
