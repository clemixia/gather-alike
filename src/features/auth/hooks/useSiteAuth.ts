import { useEffect, useState } from 'react';
import { adminSupabase } from '../../../lib/adminSupabase';
import { useAuth } from './useAuth';

export function useSiteAuth() {
  const player = useAuth();
  const admin = useAuth(adminSupabase);
  const adminToken = admin.session?.access_token;
  const [access, setAccess] = useState<{ token: string; allowed: boolean }>();

  useEffect(() => {
    if (!adminToken) return;
    const request = new AbortController();

    async function checkAccess(token: string) {
      let allowed = false;
      try {
        const { data, error } = await adminSupabase.rpc('is_superadmin').abortSignal(request.signal);
        allowed = !error && data === true;
      } catch {
        // A failed role check leaves the regular site navigation available.
      }
      if (!request.signal.aborted) setAccess({ token, allowed });
    }

    void checkAccess(adminToken);
    return () => request.abort();
  }, [adminToken]);

  return {
    loading: player.loading || admin.loading || Boolean(adminToken && access?.token !== adminToken),
    signedIn: Boolean(player.session),
    adminSignedIn: Boolean(adminToken && access?.token === adminToken && access.allowed),
  };
}
