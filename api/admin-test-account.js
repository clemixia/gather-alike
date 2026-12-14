import { createClient } from '@supabase/supabase-js';
import { readJsonBody, sendJson } from '../server/http.js';

const TEST_EMAIL = /^[a-z0-9][a-z0-9._+-]{0,63}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.test$/i;
const AUTH_OPTIONS = { persistSession: false, autoRefreshToken: false };
const MAX_BODY_BYTES = 4096;
const USER_ID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

async function deleteTestAccount(body, caller, service, response) {
  const id = body?.id;
  if (typeof id !== 'string' || !USER_ID.test(id)) return sendJson(response, 400, { error: 'Select a valid test account.' });
  const { data: canDelete, error: checkError } = await caller.rpc('admin_prepare_test_account_delete', { p_user_id: id });
  if (checkError?.code === '42501') return sendJson(response, 403, { error: checkError.message });
  if (checkError?.code === '55000') return sendJson(response, 409, { error: checkError.message });
  if (checkError?.code === 'PGRST202') return sendJson(response, 503, { error: 'Run the test-account audit migration before deleting test accounts.' });
  if (checkError) return sendJson(response, 503, { error: 'Couldn’t verify that this test account can be deleted.' });
  if (!canDelete) return sendJson(response, 200, { id });

  const { error } = await service.auth.admin.deleteUser(id);
  if (error && error.code !== 'user_not_found') return sendJson(response, 503, { error: 'Couldn’t delete the test account. Please try again.' });
  return sendJson(response, 200, { id });
}

export async function handleAdminTestAccount(request, response, env) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST' && request.method !== 'DELETE') {
    response.setHeader('Allow', 'POST, DELETE');
    return sendJson(response, 405, { error: 'Use POST to create or DELETE to remove a test account.' });
  }

  const authorization = request.headers.authorization;
  if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) {
    return sendJson(response, 401, { error: 'Sign in as a superadmin.' });
  }

  const url = env.VITE_SUPABASE_URL;
  const publicKey = env.VITE_SUPABASE_ANON_KEY;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publicKey || !serviceKey) {
    return sendJson(response, 503, { error: 'Test account management needs the server-side Supabase key.' });
  }

  try {
    const token = authorization.slice(7);
    const caller = createClient(url, publicKey, { auth: AUTH_OPTIONS, global: { headers: { Authorization: authorization } } });
    const { data: { user }, error: identityError } = await caller.auth.getUser(token);
    if (identityError || !user) return sendJson(response, 401, { error: 'Sign in again as a superadmin.' });
    const { data: actorId, error: roleError } = await caller.rpc('admin_test_account_actor');
    if (roleError?.code === '42501') return sendJson(response, 403, { error: 'Superadmin access is required.' });
    if (roleError?.code === 'PGRST202') return sendJson(response, 503, { error: 'Run the admin dashboard migration before creating test accounts.' });
    if (roleError) return sendJson(response, 503, { error: 'Superadmin access could not be verified.' });
    if (actorId !== user.id) return sendJson(response, 403, { error: 'Superadmin access is required.' });

    let body;
    try {
      body = await readJsonBody(request, MAX_BODY_BYTES);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      return sendJson(response, 400, { error: 'Send a valid JSON request.' });
    }
    if (body === undefined) return sendJson(response, 413, { error: 'The test account request is too large.' });
    if (request.method === 'DELETE') {
      const service = createClient(url, serviceKey, { auth: AUTH_OPTIONS });
      return await deleteTestAccount(body, caller, service, response);
    }

    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = body?.password;
    if (!name || name.length > 80) return sendJson(response, 400, { error: 'Enter a display name of up to 80 characters.' });
    if (email.length > 254 || !TEST_EMAIL.test(email)) {
      return sendJson(response, 400, { error: 'Use a reserved .test email, such as alex@example.test.' });
    }
    if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 72) {
      return sendJson(response, 400, { error: 'Use a password with at least 12 characters and at most 72 bytes.' });
    }

    const service = createClient(url, serviceKey, { auth: AUTH_OPTIONS });
    const { data, error } = await service.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: name },
      app_metadata: { tiny_home_test_account: true, test_created_by: user.id },
    });
    if (error?.code === 'email_exists' || error?.code === 'user_already_exists') {
      return sendJson(response, 409, { error: 'An account already uses this email. Check the Accounts list.' });
    }
    if (error?.code === 'weak_password') {
      return sendJson(response, 400, { error: 'Choose a stronger password or use Generate password.' });
    }
    if (error || !data.user) return sendJson(response, 503, { error: 'Couldn’t create the test account. Check that the dashboard migration is installed before retrying.' });
    return sendJson(response, 201, { id: data.user.id, email });
  } catch {
    return sendJson(response, 503, { error: 'Couldn’t complete the test account request. Please try again.' });
  }
}

export default function handler(request, response) {
  return handleAdminTestAccount(request, response, process.env);
}
