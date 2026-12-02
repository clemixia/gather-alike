const STUN_SERVERS: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
];

export interface CallIceConfiguration {
  iceServers: RTCIceServer[];
  relay: 'ready' | 'unconfigured' | 'unavailable';
}

export async function loadCallIceServers(
  accessToken: string | undefined,
  signal: AbortSignal,
): Promise<CallIceConfiguration> {
  const direct: CallIceConfiguration = { iceServers: STUN_SERVERS, relay: 'unavailable' };
  if (!accessToken || signal.aborted) return direct;

  const request = new AbortController();
  const abort = () => request.abort();
  const timeout = window.setTimeout(abort, 10_000);
  signal.addEventListener('abort', abort, { once: true });
  try {
    const response = await fetch('/api/call-ice-servers', {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
      signal: request.signal,
    });
    const data = await response.json() as { code?: unknown; iceServers?: unknown } | null;
    if (response.status === 503 && data?.code === 'relay_not_configured') {
      return { ...direct, relay: 'unconfigured' };
    }

    if (response.ok && Array.isArray(data?.iceServers)) {
      const relayServers: RTCIceServer[] = data.iceServers.flatMap((server) => {
        if (!server || typeof server !== 'object' ||
          !('username' in server) || typeof server.username !== 'string' || !server.username ||
          !('credential' in server) || typeof server.credential !== 'string' || !server.credential ||
          !('urls' in server)) return [];
        const urls = [server.urls].flat().filter((url): url is string =>
          typeof url === 'string' && /^turns?:[^\s]+$/i.test(url));
        return urls.length ? [{ urls, username: server.username, credential: server.credential }] : [];
      });
      if (relayServers.length) return { iceServers: [...STUN_SERVERS, ...relayServers], relay: 'ready' };
    }
  } catch {
    // A direct call can still work if the relay is unreachable.
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
  return direct;
}
