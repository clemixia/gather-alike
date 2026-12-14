import { createClient } from '@supabase/supabase-js';
import { env } from './env';

export const adminSupabase = createClient(env.supabaseUrl, env.supabaseAnonKey, {
  auth: {
    storageKey: `our-tiny-home:superadmin:${new URL(env.supabaseUrl).hostname}`,
    detectSessionInUrl: false,
  },
});
