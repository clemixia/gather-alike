import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../../../lib/supabase';
import { parseMeetCode } from '../googleMeet';

interface SavedMeeting {
  google_meet_code: string | null;
}

const REFRESH_INTERVAL = 4_000;
const REQUEST_TIMEOUT = 10_000;

export function useGoogleMeet(coupleId: string) {
  const [meeting, setMeeting] = useState<SavedMeeting | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (activeRequest.current) return;
    const request = new AbortController();
    activeRequest.current = request;
    const timeout = window.setTimeout(() => request.abort(), REQUEST_TIMEOUT);
    try {
      const { data, error } = await supabase
        .from('couples')
        .select('google_meet_code')
        .eq('id', coupleId)
        .abortSignal(request.signal)
        .single<SavedMeeting>();
      if (activeRequest.current !== request) return;
      if (error) throw error;
      setMeeting((current) => current?.google_meet_code === data.google_meet_code ? current : data);
      setLoadFailed(false);
    } catch {
      if (activeRequest.current === request) setLoadFailed(true);
    } finally {
      window.clearTimeout(timeout);
      if (activeRequest.current === request) activeRequest.current = null;
    }
  }, [coupleId]);

  useEffect(() => {
    // Both players see the same saved link even if one opens the panel before it is set up.
    let mounted = true;
    const refreshWhenVisible = () => { if (!document.hidden) void refresh(); };
    queueMicrotask(() => { if (mounted) void refresh(); });
    const timer = window.setInterval(refreshWhenVisible, REFRESH_INTERVAL);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    window.addEventListener('online', refreshWhenVisible);
    return () => {
      mounted = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      window.removeEventListener('online', refreshWhenVisible);
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [refresh]);

  async function save(code: string): Promise<string | null> {
    if (!meeting) return 'The shared link is still loading.';
    activeRequest.current?.abort();
    const request = new AbortController();
    activeRequest.current = request;
    const timeout = window.setTimeout(() => request.abort(), REQUEST_TIMEOUT);
    try {
      const update = supabase.from('couples').update({ google_meet_code: code }).eq('id', coupleId);
      // If both partners submit, the second writer must see the newly saved link before replacing it.
      const current = meeting.google_meet_code;
      const checked = current === null ? update.is('google_meet_code', null) : update.eq('google_meet_code', current);
      const { data, error } = await checked.select('google_meet_code').abortSignal(request.signal).maybeSingle<SavedMeeting>();
      if (activeRequest.current !== request) return 'The call panel was closed.';
      if (error) throw error;
      if (!data) return 'The shared link changed. Check the new link before trying again.';
      setMeeting(data);
      setLoadFailed(false);
      return null;
    } catch {
      return 'Couldn’t save the Google Meet link. Try again.';
    } finally {
      window.clearTimeout(timeout);
      if (activeRequest.current === request) {
        activeRequest.current = null;
        void refresh();
      }
    }
  }

  return {
    code: parseMeetCode(meeting?.google_meet_code ?? ''),
    ready: meeting !== null,
    loadFailed: meeting === null && loadFailed,
    refresh,
    save,
  };
}
