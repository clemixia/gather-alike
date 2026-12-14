import { createClient } from '@supabase/supabase-js';
import { env } from './env';

export const adminSupabase = createClient(env.supabaseUrl, env.supabaseAnonKey, {
  auth: {
    storageKey: `our-tiny-home:superadmin:${new URL(env.supabaseUrl).hostname}`,
    flowType: 'pkce',
    detectSessionInUrl: false,
  },
});

export async function verifyAdminSignIn(): Promise<string | null> {
  const { data: allowed, error } = await adminSupabase.rpc('is_superadmin');
  if (!error && allowed === true) return null;

  await adminSupabase.auth.signOut({ scope: 'local' });
  return error ? 'We couldn’t verify superadmin access. Please try again.'
    : 'This account doesn’t have superadmin access.';
}

export async function finishAdminGoogleSignIn(code: string, flowId: string): Promise<string | null> {
  const { error } = await adminSupabase.auth.exchangeCodeForSession(code, { flowId });
  if (error) return 'We couldn’t complete Google sign-in. Please try again.';
  return verifyAdminSignIn();
}
