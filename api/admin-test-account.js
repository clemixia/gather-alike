import { createClient } from '@supabase/supabase-js';

const TEST_EMAIL = /^[a-z0-9][a-z0-9._+-]{0,63}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.test$/i;
const AUTH_OPTIONS = { persistSession: false, autoRefreshToken: false };

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'Use POST to create a test account.' });
  }

  const authorization = request.headers.authorization;
  if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) {
    return response.status(401).json({ error: 'Sign in as a superadmin.' });
  }

  const url = process.env.VITE_SUPABASE_URL;
  const publicKey = process.env.VITE_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publicKey || !serviceKey) {
    return response.status(503).json({ error: 'Test account creation needs the server-side Supabase key.' });
  }

  try {
    const token = authorization.slice(7);
    const caller = createClient(url, publicKey, { auth: AUTH_OPTIONS, global: { headers: { Authorization: authorization } } });
    const { data: { user }, error: identityError } = await caller.auth.getUser(token);
    if (identityError || !user) return response.status(401).json({ error: 'Sign in again as a superadmin.' });
    const { data: actorId, error: roleError } = await caller.rpc('admin_test_account_actor');
    if (roleError?.code === '42501') return response.status(403).json({ error: 'Superadmin access is required.' });
    if (roleError?.code === 'PGRST202') return response.status(503).json({ error: 'Run the admin dashboard migration before creating test accounts.' });
    if (roleError) return response.status(503).json({ error: 'Superadmin access could not be verified.' });
    if (actorId !== user.id) return response.status(403).json({ error: 'Superadmin access is required.' });

    const body = request.body;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = body?.password;
    if (!name || name.length > 80) return response.status(400).json({ error: 'Enter a display name of up to 80 characters.' });
    if (email.length > 254 || !TEST_EMAIL.test(email)) {
      return response.status(400).json({ error: 'Use a reserved .test email, such as alex@example.test.' });
    }
    if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 72) {
      return response.status(400).json({ error: 'Use a password with at least 12 characters and at most 72 bytes.' });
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
      return response.status(409).json({ error: 'An account already uses this email. Check the Accounts list.' });
    }
    if (error?.code === 'weak_password') {
      return response.status(400).json({ error: 'Choose a stronger password or use Generate password.' });
    }
    if (error || !data.user) return response.status(503).json({ error: 'Couldn’t create the test account. Check that the dashboard migration is installed before retrying.' });
    return response.status(201).json({ id: data.user.id, email });
  } catch {
    return response.status(503).json({ error: 'Couldn’t create the test account. Please try again.' });
  }
}
