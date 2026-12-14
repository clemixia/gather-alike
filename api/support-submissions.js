import { createHmac, randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { createClient } from '@supabase/supabase-js';
import { readJsonBody, sendJson } from '../server/http.js';

const BUCKET = 'support-attachments';
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_BASE64_LENGTH = 4 * Math.ceil(MAX_IMAGE_BYTES / 3);
const MAX_BODY_BYTES = MAX_BASE64_LENGTH + 64 * 1024;
const KINDS = { feedback: 'Feedback', help: 'Help request', report: 'Problem report' };
const UUID_V4 = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readField(value, limit, label, required = false) {
  if (value != null && typeof value !== 'string') throw new Error(`Enter a valid ${label}.`);
  const text = value?.trim() || null;
  if (required && !text) throw new Error(`Enter your ${label}.`);
  if (text && text.length > limit) throw new Error(`Keep ${label} within ${limit} characters.`);
  return text;
}

function readImage(value) {
  if (value == null) return null;
  const { base64 } = value;
  if (typeof base64 !== 'string' || base64.length > MAX_BASE64_LENGTH ||
      base64.length % 4 !== 0 || !/^[a-z\d+/]+={0,2}$/i.test(base64)) {
    throw new Error('Attach a PNG, JPEG, or WebP image up to 2 MB.');
  }

  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length <= MAX_IMAGE_BYTES) {
    if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) {
      return { bytes, extension: 'png', contentType: 'image/png' };
    }
    if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) {
      return { bytes, extension: 'jpg', contentType: 'image/jpeg' };
    }
    if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
      return { bytes, extension: 'webp', contentType: 'image/webp' };
    }
  }
  throw new Error('Attach a PNG, JPEG, or WebP image up to 2 MB.');
}

function readSubmission(body, headers) {
  if (!body || typeof body.kind !== 'string' || !Object.hasOwn(KINDS, body.kind) ||
      typeof body.id !== 'string' || !UUID_V4.test(body.id)) {
    throw new Error('This submission is invalid. Refresh the page and try again.');
  }
  const { kind } = body;
  const email = kind === 'feedback' ? null : readField(body.email, 254, 'email', kind === 'help');
  if (email && !EMAIL.test(email)) throw new Error('Enter a valid email address.');
  if (kind === 'feedback' && (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5)) {
    throw new Error('Choose a satisfaction rating from 1 to 5.');
  }

  return {
    record: {
      id: body.id.toLowerCase(),
      kind,
      name: readField(body.name, 100, 'name', true),
      email,
      rating: kind === 'feedback' ? body.rating : null,
      message: readField(body.message, 3000, 'message', true),
      expected: kind === 'report' ? readField(body.expected, 1000, 'expected result') : null,
      steps: kind === 'report' ? readField(body.steps, 1000, 'steps to reproduce') : null,
      app_version: kind === 'report' ? readField(body.appVersion, 32, 'app version') : null,
      browser: kind === 'report' && typeof headers['user-agent'] === 'string' ? headers['user-agent'].slice(0, 500) : null,
    },
    image: readImage(body.attachment),
  };
}

async function notifySupport(record, env) {
  const key = env.SUPPORT_RESEND_API_KEY;
  const from = env.SUPPORT_EMAIL_FROM;
  const to = env.SUPPORT_EMAIL_TO;
  if (!key || !from || !to) return;

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `support-${record.id}` },
      body: JSON.stringify({
        from, to: [to], subject: `Our Tiny Home · ${KINDS[record.kind]}`,
        text: `A new ${KINDS[record.kind].toLowerCase()} was submitted.\n\nReference ${record.id}\n\nOpen the superadmin inbox to read it.`,
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) console.warn('Support notification failed', response.status);
  } catch {
    console.warn('Support notification could not be sent');
  }
}

export async function handleSupportSubmission(request, response, env) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return sendJson(response, 405, { error: 'Use POST to send a submission.' });
  }

  if (request.headers['sec-fetch-site'] === 'cross-site') {
    return sendJson(response, 403, { error: 'Submit this form from Our Tiny Home.' });
  }
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
    return sendJson(response, 415, { error: 'Send the form as JSON.' });
  }

  const project = env.VITE_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!project || !key) return sendJson(response, 503, { error: 'The support inbox is unavailable right now.' });

  let submission;
  try {
    const body = await readJsonBody(request, MAX_BODY_BYTES);
    if (body === undefined) return sendJson(response, 413, { error: 'Attach a PNG, JPEG, or WebP image up to 2 MB.' });
    submission = readSubmission(body, request.headers);
  } catch (error) {
    const message = error instanceof SyntaxError ? 'The form couldn’t be read. Please try again.' : error.message;
    return sendJson(response, 400, { error: message });
  }

  const { record, image } = submission;
  try {
    const db = createClient(project, key, { auth: { persistSession: false, autoRefreshToken: false } });
    // Vercel supplies this header at its ingress. Other deployments use the socket address.
    const forwarded = env.VERCEL ? request.headers['x-vercel-forwarded-for']?.split(',')[0].trim() : null;
    const address = forwarded && isIP(forwarded) ? forwarded : request.socket?.remoteAddress;
    const clientKey = createHmac('sha256', key).update(`support-rate:${address ?? 'unknown'}`).digest('hex');
    const table = db.from('support_submissions');
    const existing = await table.select('id').eq('id', record.id).maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data) return sendJson(response, 200, { id: record.id });

    const rate = await db.rpc('reserve_support_attempt', { p_client_key: clientKey });
    if (rate.error) throw rate.error;
    if (rate.data !== true) {
      const retryAfter = 3600 - Math.floor((Date.now() % 3_600_000) / 1000);
      response.setHeader('Retry-After', retryAfter);
      return sendJson(response, 429, { error: 'Too many submissions. Please try again later.' });
    }

    if (image) {
      const path = `${record.id}/${randomUUID()}.${image.extension}`;
      const { error } = await db.storage.from(BUCKET).upload(path, image.bytes, { contentType: image.contentType, cacheControl: '0' });
      if (error) throw error;
      record.attachment_path = path;
    }

    const { error } = await table.insert(record);
    if (error) {
      // Delete only when the database confirms the insert failed. A lost response may hide a committed row.
      if (record.attachment_path && /^2[23][\dA-Z]{3}$/.test(error.code)) {
        await db.storage.from(BUCKET).remove([record.attachment_path]);
      }
      if (error.code === '23505') return sendJson(response, 200, { id: record.id });
      throw error;
    }

    await notifySupport(record, env);
    return sendJson(response, 201, { id: record.id });
  } catch (error) {
    console.error('Support submission failed', error.code ?? error.name ?? 'unknown');
    return sendJson(response, 503, { error: 'We couldn’t send your submission. Please try again.' });
  }
}

export default function handler(request, response) {
  return handleSupportSubmission(request, response, process.env);
}
