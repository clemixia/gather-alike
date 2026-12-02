export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).json({ error: 'Method not allowed' });
  }

  const keyId = process.env.CALL_TURN_KEY_ID;
  const apiToken = process.env.CALL_TURN_KEY_API_TOKEN;
  if (!keyId || !apiToken) {
    return response.status(503).json({ code: 'relay_not_configured', error: 'Call relay is not configured' });
  }

  const authorization = request.headers.authorization;
  if (!authorization?.startsWith('Bearer ')) {
    return response.status(401).json({ error: 'Sign in to request call relay credentials' });
  }

  try {
    const user = await fetch(new URL('/auth/v1/user', process.env.VITE_SUPABASE_URL), {
      headers: { Authorization: authorization, apikey: process.env.VITE_SUPABASE_ANON_KEY },
      signal: AbortSignal.timeout(3000),
    });
    if (user.status === 401 || user.status === 403) {
      return response.status(401).json({ error: 'Invalid session' });
    }
    if (!user.ok) return response.status(502).json({ error: 'Could not verify session' });

    const relay = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: 3600 }),
      signal: AbortSignal.timeout(4000),
    });
    if (!relay.ok) return response.status(502).json({ error: 'Call relay provider unavailable' });

    const { iceServers } = await relay.json();
    if (!Array.isArray(iceServers)) return response.status(502).json({ error: 'Invalid call relay response' });
    const turnServers = iceServers.flatMap((server) => {
      if (typeof server?.username !== 'string' || !server.username ||
        typeof server?.credential !== 'string' || !server.credential) return [];
      const urls = [server.urls].flat().filter((url) =>
        typeof url === 'string' && /^turns?:[^\s]+$/i.test(url) && !/:53(?:\?|$)/.test(url));
      return urls.length ? [{ urls, username: server.username, credential: server.credential }] : [];
    });
    if (!turnServers.length) return response.status(502).json({ error: 'No usable TURN servers returned by provider' });
    return response.status(200).json({ iceServers: turnServers });
  } catch {
    return response.status(502).json({ error: 'Could not get call relay credentials' });
  }
}
