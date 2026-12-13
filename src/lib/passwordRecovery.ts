import { createClient, isAuthError, type SupabaseClient } from '@supabase/supabase-js';
import { AUTH_CALLBACK_PATH } from '../app/paths';
import { env, isSupabaseConfigured } from './env';

let recoveryClient: SupabaseClient;
let verification: Promise<boolean> | undefined;
const RESET_COOLDOWN_MS = 60_000;
const RESET_RETRY_KEY = 'our-tiny-home:password-reset-retry-at';
let resetRetryAt = 0;

export function getPasswordResetRetryAt() {
  try {
    const saved = Number(localStorage.getItem(RESET_RETRY_KEY));
    if (Number.isFinite(saved)) return Math.max(saved, resetRetryAt);
  } catch {
    // Keep the cooldown in memory when browser storage is unavailable.
  }
  return resetRetryAt;
}

export function isRecoveryCallback(url: URL) {
  if (url.pathname.replace(/\/$/, '') !== AUTH_CALLBACK_PATH) return false;
  const fragment = new URLSearchParams(url.hash.slice(1));
  return fragment.get('type') === 'recovery' || url.searchParams.get('type') === 'recovery';
}

function recoveryAuth() {
  if (!isSupabaseConfigured()) throw new Error('Password recovery is unavailable.');
  recoveryClient ??= createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      // An email can open in a different browser than the requesting device.
      flowType: 'implicit',
      storageKey: 'tiny-home-password-recovery',
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return recoveryClient.auth;
}

export async function sendPasswordReset(email: string): Promise<'requested' | 'cooldown'> {
  const now = Date.now();
  if (getPasswordResetRetryAt() > now) return 'cooldown';

  const auth = recoveryAuth();
  // Reserve before the request so a double tap or page reload cannot send it again.
  resetRetryAt = now + RESET_COOLDOWN_MS;
  try {
    localStorage.setItem(RESET_RETRY_KEY, String(resetRetryAt));
  } catch {
    // Supabase still applies its server-side limits.
  }

  const { error } = await auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + AUTH_CALLBACK_PATH,
  });
  if (error) {
    const neutral = isAuthError(error) && (error.status === 429 || error.code === 'over_request_rate_limit' ||
      error.code === 'over_email_send_rate_limit' || error.code === 'user_not_found');
    if (!neutral) throw error;
  }
  // Use the same confirmation for accepted, unknown, and rate-limited addresses.
  return 'requested';
}

async function verifyLink() {
  const url = new URL(window.location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  const accessToken = fragment.get('access_token');
  const refreshToken = fragment.get('refresh_token');
  const tokenHash = url.searchParams.get('token_hash');
  // Keep recovery credentials out of subsequent URLs and browser history.
  window.history.replaceState(window.history.state, '', url.pathname);

  if (fragment.get('type') === 'recovery' && accessToken && refreshToken) {
    const { data, error } = await recoveryAuth().setSession({ access_token: accessToken, refresh_token: refreshToken });
    return !error && Boolean(data.session);
  }

  if (url.searchParams.get('type') === 'recovery' && tokenHash) {
    const { data, error } = await recoveryAuth().verifyOtp({ type: 'recovery', token_hash: tokenHash });
    return !error && Boolean(data.session);
  }

  return false;
}

export function verifyPasswordReset() {
  // StrictMode mounts effects twice, while the emailed recovery token is single-use.
  verification ??= verifyLink().catch(() => false);
  return verification;
}

export async function saveNewPassword(password: string) {
  if (!await verifyPasswordReset()) throw new Error('Request a new password reset link.');
  const auth = recoveryAuth();
  const { error } = await auth.updateUser({ password });
  if (error) throw error;
  verification = Promise.resolve(false);
  await auth.signOut({ scope: 'local' });
}
