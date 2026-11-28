import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase';

export interface Profile {
  id: string;
  display_name: string;
  avatar: Record<string, string>;
  created_at: string;
  updated_at: string;
}

export function useProfile(userId: string | null) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProfile = useCallback(async (signal?: AbortSignal) => {
    if (signal?.aborted) return;
    if (!userId || !supabase) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const { data, error: fetchError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (signal?.aborted) return;

    if (fetchError) {
      setError(fetchError.message);
      setProfile(null);
    } else {
      setProfile(data);
    }
    
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => void fetchProfile(controller.signal));
    return () => controller.abort();
  }, [fetchProfile]);

  const refetch = useCallback(() => fetchProfile(), [fetchProfile]);

  const updateProfile = useCallback(async (updates: Partial<Profile>) => {
    if (!userId || !supabase) return;

    const { data, error: updateError } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', userId)
      .select()
      .single();

    if (updateError) {
      setError(updateError.message);
    } else {
      setProfile(data);
    }
  }, [userId]);

  return { profile, loading, error, updateProfile, refetch };
}