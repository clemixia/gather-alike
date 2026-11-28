import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase';

export interface CoupleData {
  couple_id: string;
  couple_name: string;
  partner_id: string | null;
  house_id: string | null;
  layout_id: string | null;
}

async function withReadTimeout<T>(promise: PromiseLike<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Supabase is taking too long to respond.')), 10000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function errorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message || fallback;
  }
  return fallback;
}

async function requestInvitation(coupleId: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data: code, error } = await supabase.rpc('create_invitation', { p_couple_id: coupleId });
  if (error) throw error;
  if (typeof code !== 'string' || !code) throw new Error('No invitation code was returned.');
  return code;
}

export function useCouple(userId: string | null, loadInvitation = false) {
  const [couple, setCouple] = useState<CoupleData | null>(null);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadedUserId, setLoadedUserId] = useState<string | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const fetchCouple = useCallback(async (signal?: AbortSignal, background = false) => {
    if (signal?.aborted) return;
    if (!background) {
      setLoadError(null);
      setInviteError(null);
      setInviteCode(null);
    }

    if (!userId || !supabase) {
      if (background) return;
      setCouple(null);
      setLoadedUserId(userId);
      setLoading(false);
      return;
    }

    if (!background) setLoading(true);
    try {
      const { data, error: coupleError } = await withReadTimeout(supabase.rpc('get_my_couple'));
      if (signal?.aborted) return;
      if (coupleError) throw coupleError;
      let myCouple: CoupleData | null = data?.[0] ?? null;

      // Older deployments may return the couple without the house details.
      if (myCouple && !myCouple.house_id) {
        const { data: houses } = await withReadTimeout(supabase
          .from('house_worlds')
          .select('id, layout_id')
          .eq('couple_id', myCouple.couple_id)
          .order('created_at', { ascending: true })
          .limit(1));
        if (signal?.aborted) return;
        if (houses?.[0]) {
          myCouple = { ...myCouple, house_id: houses[0].id, layout_id: myCouple.layout_id ?? houses[0].layout_id };
        }
      }

      if (background) {
        if (myCouple) setCouple(myCouple);
        return;
      }

      setCouple(myCouple);
      if (!loadInvitation || !myCouple || myCouple.partner_id) return;

      try {
        const { data: invites, error: lookupError } = await withReadTimeout(supabase
          .from('invitations')
          .select('code')
          .eq('couple_id', myCouple.couple_id)
          .is('used_at', null)
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false })
          .limit(1));
        if (signal?.aborted) return;
        if (lookupError) throw lookupError;
        setInviteCode(invites?.[0]?.code ?? null);
      } catch (err) {
        if (!signal?.aborted) setInviteError(errorMessage(err, 'Couldn’t load the invitation code.'));
      }
    } catch (err) {
      if (signal?.aborted || background) return;
      setLoadError(errorMessage(err, 'Couldn’t load your home.'));
      setCouple(null);
    } finally {
      if (!signal?.aborted && !background) {
        setLoadedUserId(userId);
        setLoading(false);
      }
    }
  }, [loadInvitation, userId]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => void fetchCouple(controller.signal));
    return () => controller.abort();
  }, [fetchCouple]);

  const refetch = useCallback(() => fetchCouple(), [fetchCouple]);
  const refreshMembership = useCallback((signal: AbortSignal) => fetchCouple(signal, true), [fetchCouple]);

  const createCouple = useCallback(async (name: string) => {
    if (!userId || !supabase) return null;
    setError(null);

    try {
      const { data: coupleId, error: createError } = await supabase.rpc('create_couple', {
        p_name: name,
        p_layout_id: 'cozy-house',
      });
      if (createError) throw createError;
      if (typeof coupleId !== 'string' || !coupleId) throw new Error('No home was returned.');

      // The invite route loads the saved home. Refreshing here races the setup page's redirect.
      try {
        await requestInvitation(coupleId);
        return { invitationError: null };
      } catch (err) {
        return { invitationError: errorMessage(err, 'Couldn’t create an invitation code.') };
      }
    } catch (err) {
      setError(errorMessage(err, 'Couldn’t create your home.'));
      return null;
    }
  }, [userId]);

  const createInvite = useCallback(async () => {
    if (!userId || !couple || couple.partner_id) return;
    setInviteError(null);
    try {
      setInviteCode(await requestInvitation(couple.couple_id));
    } catch (err) {
      setInviteError(errorMessage(err, 'Couldn’t create an invitation code.'));
    }
  }, [userId, couple]);

  const joinCouple = useCallback(async (code: string) => {
    if (!userId || !supabase) return false;
    setError(null);
    try {
      const { error: joinError } = await supabase.rpc('join_couple_by_code', { p_code: code });
      if (joinError) throw joinError;
      return true;
    } catch (err) {
      setError(errorMessage(err, 'Invalid or expired invitation code.'));
      return false;
    }
  }, [userId]);

  return {
    couple,
    inviteCode,
    loading: loading || loadedUserId !== userId,
    loadError,
    error,
    inviteError,
    createCouple,
    createInvite,
    joinCouple,
    refetch,
    refreshMembership,
  };
}
