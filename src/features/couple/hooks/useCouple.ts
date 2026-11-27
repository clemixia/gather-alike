import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase';

export interface CoupleData {
  couple_id: string;
  couple_name: string;
  partner_id: string | null;
  house_id: string | null;
  layout_id: string | null;
}

function withTimeout<T>(promise: PromiseLike<T>, milliseconds: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      setTimeout(() => reject(new Error('Supabase is taking too long to respond.')), milliseconds);
    }),
  ]);
}

function errorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message || fallback;
  }
  return fallback;
}

export function useCouple(userId: string | null) {
  const [couple, setCouple] = useState<CoupleData | null>(null);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadedUserId, setLoadedUserId] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const fetchCouple = useCallback(async (signal?: AbortSignal) => {
    if (signal?.aborted) return;
    if (!userId || !supabase) {
      setLoadedUserId(userId);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const { data: coupleData, error: coupleError } = await withTimeout(
        supabase.rpc('get_my_couple'),
        10000
      );

      if (signal?.aborted) return;
      if (coupleError) throw coupleError;

      const myCouple = coupleData?.[0] ?? null;

      // 🛠️ Fallback: if the RPC didn't return house_id, fetch it from house_worlds
      if (myCouple && !myCouple.house_id && supabase) {
        const { data: hw } = await supabase
          .from('house_worlds')
          .select('id, layout_id')
          .eq('couple_id', myCouple.couple_id)
          .order('created_at', { ascending: true })
          .limit(1);
        if (signal?.aborted) return;
        if (hw?.[0]) {
          myCouple.house_id = hw[0].id;
          if (!myCouple.layout_id) myCouple.layout_id = hw[0].layout_id;
        }
      }

      setCouple(myCouple);

      if (myCouple) {
        const { data: invites, error: inviteError } = await supabase
          .from('invitations')
          .select('code')
          .eq('couple_id', myCouple.couple_id)
          .is('used_at', null)
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false })
          .limit(1);

        if (signal?.aborted) return;
        if (inviteError) throw inviteError;
        setInviteCode(invites?.[0]?.code ?? null);
      } else {
        setInviteCode(null);
      }
    } catch (err) {
      if (signal?.aborted) return;
      setError(errorMessage(err, 'Failed to load your home.'));
      setCouple(null);
      setInviteCode(null);
    } finally {
      if (!signal?.aborted) {
        setLoadedUserId(userId);
        setLoading(false);
      }
    }
  }, [userId]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => void fetchCouple(controller.signal));
    return () => controller.abort();
  }, [fetchCouple]);

  const refetch = useCallback(() => fetchCouple(), [fetchCouple]);

  const createCouple = useCallback(
    async (name: string = 'Our Home') => {
      if (!userId || !supabase) return null;

      setError(null);

      try {
        const { data: coupleId, error: createError } = await supabase.rpc('create_couple', {
          p_name: name,
          p_layout_id: 'cozy-house',
        });

        if (createError) throw createError;

        const { data: code, error: inviteError } = await supabase.rpc('create_invitation', {
          p_couple_id: coupleId,
        });

        if (inviteError) throw inviteError;

        setInviteCode(code);
        await fetchCouple();

        return code;
      } catch (err) {
        setError(errorMessage(err, 'Failed to create couple.'));
        return null;
      }
    },
    [userId, fetchCouple]
  );

  const createInvite = useCallback(async () => {
    if (!userId || !supabase) return null;

    if (!couple) {
      setError('No couple found.');
      return null;
    }

    setError(null);

    try {
      const { data: code, error: inviteError } = await supabase.rpc('create_invitation', {
        p_couple_id: couple.couple_id,
      });

      if (inviteError) throw inviteError;

      setInviteCode(code);
      return code;
    } catch (err) {
      setError(errorMessage(err, 'Failed to create invitation.'));
      return null;
    }
  }, [userId, couple]);

  const joinCouple = useCallback(
    async (code: string): Promise<boolean> => {
      if (!userId || !supabase) return false;

      setError(null);

      try {
        const { error: joinError } = await supabase.rpc('join_couple_by_code', {
          p_code: code,
        });

        if (joinError) throw joinError;

        await fetchCouple();
        return true;
      } catch (err) {
        console.error('Failed to join couple:', err);
        setError(errorMessage(err, 'Invalid or expired invitation code.'));
        return false;
      }
    },
    [userId, fetchCouple]
  );

  return {
    couple,
    inviteCode,
    loading: loading || loadedUserId !== userId,
    error,
    createCouple,
    createInvite,
    joinCouple,
    refetch,
  };
}