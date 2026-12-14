import { createClient } from '@supabase/supabase-js';
import { nativeApp } from './nativeApp';
import { ADMIN_PATH, RESET_PASSWORD_PATH } from '../app/paths';
import { readAdminGoogleFlow } from './adminGoogleFlow';
import { isRecoveryCallback } from './passwordRecovery';

// Vite uses import.meta.env, NOT process.env!
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Supabase environment variables are missing! Check your .env file.');
}

const currentUrl = new URL(window.location.href);
const recoveryLink = currentUrl.pathname.replace(/\/$/, '') === RESET_PASSWORD_PATH || isRecoveryCallback(currentUrl);
const adminRoute = currentUrl.pathname === ADMIN_PATH || currentUrl.pathname.startsWith(`${ADMIN_PATH}/`);

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    flowType: nativeApp() ? 'pkce' : 'implicit',
    detectSessionInUrl: !recoveryLink && !adminRoute && !readAdminGoogleFlow(currentUrl),
  },
});
