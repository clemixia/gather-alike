import { supabase } from '../../../lib/supabase';

const STUN_SERVERS: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
];

export async function loadCallIceServers(signal: AbortSignal): Promise<RTCIceServer[]> {
  if (import.meta.env.VITE_CALL_TURN_ENABLED !== 'true') return STUN_SERVERS;

  const request = new AbortController();
  const abort = () => request.abort();
  const timeout = window.setTimeout(abort, 4_000);
  signal.addEventListener('abort', abort, { once: true });
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session || signal.aborted) return STUN_SERVERS;
    const response = await fetch('/api/call-ice-servers', {
      headers: { Authorization: `Bearer ${session.access_token}` },
      signal: request.signal,
    });
    if (response.ok) {
      const { iceServers } = await response.json();
      if (Array.isArray(iceServers) && iceServers.length) return [...STUN_SERVERS, ...iceServers];
    }
  } catch {
    // Direct connections can still work when the relay provider is unreachable.
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
  return STUN_SERVERS;
}
