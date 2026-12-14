import { createClient } from '@supabase/supabase-js';
import { readJsonBody, sendJson } from '../server/http.js';

const AUTH_OPTIONS = { persistSession: false, autoRefreshToken: false };
const SUBMISSION_ID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export async function handleAdminSupportPurge(request, response, env) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'DELETE') {
    response.setHeader('Allow', 'DELETE');
    return sendJson(response, 405, { error: 'Use DELETE to permanently remove a submission.' });
  }

  const authorization = request.headers.authorization;
  if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) {
    return sendJson(response, 401, { error: 'Sign in as a superadmin.' });
  }

  const url = env.VITE_SUPABASE_URL;
  const publicKey = env.VITE_SUPABASE_ANON_KEY;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publicKey || !serviceKey) {
    return sendJson(response, 503, { error: 'Permanent deletion needs the server-side Supabase configuration.' });
  }

  let purgePending = false;
  try {
    const caller = createClient(url, publicKey, { auth: AUTH_OPTIONS });
    const { data: { user }, error: identityError } = await caller.auth.getUser(authorization.slice(7));
    if (identityError || !user) return sendJson(response, 401, { error: 'Sign in again as a superadmin.' });

    let body;
    try {
      body = await readJsonBody(request, 4096);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      return sendJson(response, 400, { error: 'Send a valid JSON request.' });
    }
    if (body === undefined) return sendJson(response, 413, { error: 'The delete request is too large.' });
    const id = body?.id;
    if (typeof id !== 'string' || !SUBMISSION_ID.test(id)) {
      return sendJson(response, 400, { error: 'Select a valid submission.' });
    }

    const service = createClient(url, serviceKey, { auth: AUTH_OPTIONS });
    const args = { p_id: id, p_actor_id: user.id };
    const { data, error } = await service.rpc('prepare_support_purge', args);
    if (error?.code === '42501') return sendJson(response, 403, { error: 'Superadmin access is required.' });
    if (error?.code === 'P0002') return sendJson(response, 404, { error: 'Submission not found.' });
    if (error?.code === '55000') return sendJson(response, 409, { error: 'Move the submission to the recycle bin first.' });
    if (error?.code === 'PGRST202') return sendJson(response, 503, { error: 'Run the permanent deletion migration first.' });
    if (error || !data) throw new Error('Couldn’t prepare permanent deletion.');
    if (data.already_purged === true) return sendJson(response, 200, { id });

    purgePending = true;
    if (data.attachment_path) {
      const { error: storageError } = await service.storage.from('support-attachments').remove([data.attachment_path]);
      if (storageError) throw new Error('Couldn’t delete the attachment.');
    }

    const { error: finishError } = await service.rpc('finish_support_purge', args);
    if (finishError) throw new Error('Couldn’t complete permanent deletion.');
    return sendJson(response, 200, { id });
  } catch {
    return sendJson(response, 503, { error: 'Couldn’t finish permanently deleting the submission. Please try again.', purgePending });
  }
}

export default function handler(request, response) {
  return handleAdminSupportPurge(request, response, process.env);
}
