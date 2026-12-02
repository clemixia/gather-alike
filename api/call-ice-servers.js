import { createHmac } from 'node:crypto';

const TURN_CREDENTIAL_TTL = 3600;

function turnUrls(values) {
  return values.filter((url) => typeof url === 'string').map((url) => url.trim()).filter((url) =>
    /^turns?:[^\s]+$/i.test(url) && !/:53(?:\?|$)/.test(url));
}

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).json({ error: 'Method not allowed' });
  }

  const meteredDomain = process.env.CALL_TURN_METERED_DOMAIN?.trim().toLowerCase();
  const meteredApiKey = process.env.CALL_TURN_METERED_API_KEY?.trim();
  const meteredUrlsSetting = process.env.CALL_TURN_METERED_URLS;
  const meteredUsername = process.env.CALL_TURN_METERED_USERNAME?.trim();
  const meteredPassword = process.env.CALL_TURN_METERED_PASSWORD;
  const useMeteredCredential = Boolean(meteredUrlsSetting || meteredUsername || meteredPassword);
  const useMetered = useMeteredCredential || Boolean(meteredDomain || meteredApiKey);
  const meteredUrls = turnUrls((meteredUrlsSetting ?? '').split(','));
  const keyId = process.env.CALL_TURN_KEY_ID;
  const apiToken = process.env.CALL_TURN_KEY_API_TOKEN;
  const selfHostedUrls = process.env.CALL_TURN_URLS;
  const sharedSecret = process.env.CALL_TURN_SHARED_SECRET;
  const useSelfHosted = !useMetered && Boolean(selfHostedUrls || sharedSecret);
  const urls = turnUrls((selfHostedUrls ?? '').split(','));
  const meteredConfigured = useMeteredCredential
    ? meteredUrls.length > 0 && meteredUsername && meteredPassword
    : meteredApiKey && /^[a-z0-9_-]{1,63}\.metered\.live$/.test(meteredDomain ?? '');
  const otherRelayConfigured = useSelfHosted ? urls.length > 0 && sharedSecret : keyId && apiToken;
  const configured = useMetered ? meteredConfigured : otherRelayConfigured;
  if (!configured) {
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

    if (useMeteredCredential) {
      return response.status(200).json({
        iceServers: [{ urls: meteredUrls, username: meteredUsername, credential: meteredPassword }],
      });
    }

    if (useSelfHosted) {
      const { id } = await user.json();
      if (typeof id !== 'string' || !id) {
        return response.status(502).json({ error: 'Could not verify session' });
      }
      const expiry = Math.floor(Date.now() / 1000) + TURN_CREDENTIAL_TTL;
      const username = `${expiry}:${id}`;
      // coturn's TURN REST authentication uses a Base64 HMAC-SHA1 password.
      const credential = createHmac('sha1', sharedSecret).update(username).digest('base64');
      return response.status(200).json({ iceServers: [{ urls, username, credential }] });
    }

    let relay;
    if (useMetered) {
      const endpoint = new URL(`https://${meteredDomain}/api/v1/turn/credentials`);
      endpoint.searchParams.set('apiKey', meteredApiKey);
      relay = await fetch(endpoint, {
        redirect: 'error',
        signal: AbortSignal.timeout(4000),
      });
    } else {
      relay = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttl: TURN_CREDENTIAL_TTL }),
        signal: AbortSignal.timeout(4000),
      });
    }
    if (!relay.ok) return response.status(502).json({ error: 'Call relay provider unavailable' });

    const data = await relay.json();
    const iceServers = useMetered ? data : data?.iceServers;
    if (!Array.isArray(iceServers)) return response.status(502).json({ error: 'Invalid call relay response' });
    const turnServers = iceServers.flatMap((server) => {
      if (typeof server?.username !== 'string' || !server.username ||
        typeof server?.credential !== 'string' || !server.credential) return [];
      const serverUrls = turnUrls([server.urls].flat());
      return serverUrls.length ? [{ urls: serverUrls, username: server.username, credential: server.credential }] : [];
    });
    if (!turnServers.length) return response.status(502).json({ error: 'No usable TURN servers returned by provider' });
    return response.status(200).json({ iceServers: turnServers });
  } catch {
    return response.status(502).json({ error: 'Could not get call relay credentials' });
  }
}
