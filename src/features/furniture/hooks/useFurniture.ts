import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../../lib/supabase';
import type { FurnitureInstance } from '../../../game/entities/furniture';
import { furnitureYFromStorage, furnitureYToStorage } from '../../../game/world/layouts';

function asFurniture(row: FurnitureInstance): FurnitureInstance {
  return {
    ...row,
    x: Number(row.x),
    y: furnitureYFromStorage(Number(row.y)),
    rotation: Number(row.rotation) || 0,
  };
}

/** `_userId` is accepted for a future `created_by` column; nothing reads it yet. */
export function useFurniture(houseId: string | null) {
  const [furniture, setFurniture] = useState<FurnitureInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const draggingRef = useRef<Set<string>>(new Set());

  // Load furniture
  useEffect(() => {
    async function load() {
      if (!houseId || !supabase) {
        setFurniture([]);
        setLoading(false);
        return;
      }

      setLoading(true);

      const { data, error } = await supabase
        .from('furniture')
        .select('*')
        .eq('house_id', houseId)
        .order('created_at', { ascending: true });

      if (error) {
        console.error('Failed to load furniture:', error);
      } else {
        setFurniture((data ?? []).map(asFurniture));
      }
      setLoading(false);
    }
    load();
  }, [houseId]);

  // Subscribe to realtime changes
  useEffect(() => {
    if (!houseId || !supabase) return;

    const channel = supabase
      .channel(`furniture:${houseId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'furniture',
          filter: `house_id=eq.${houseId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const newItem = asFurniture(payload.new as FurnitureInstance);
            setFurniture((prev) => {
              if (prev.some((f) => f.id === newItem.id)) return prev;
              return [...prev, newItem];
            });
          } else if (payload.eventType === 'UPDATE') {
            const updated = asFurniture(payload.new as FurnitureInstance);
            // Don't update if we're currently dragging this item
            if (draggingRef.current.has(updated.id)) return;
            setFurniture((prev) =>
              prev.map((f) => (f.id === updated.id ? updated : f))
            );
          } else if (payload.eventType === 'DELETE') {
            const deleted = payload.old as FurnitureInstance;
            setFurniture((prev) => prev.filter((f) => f.id !== deleted.id));
          }
        }
      )
      .subscribe();

    channelRef.current = channel;

    return () => {
      if (supabase) supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [houseId]);

  const addFurniture = useCallback(
    async (type: string, x: number, y: number): Promise<FurnitureInstance | null> => {
      console.log('🪑 addFurniture → houseId:', houseId, '| type:', type, '| at:', x, y);
      if (!houseId || !supabase) {
        console.warn('⚠️ ABORTED: houseId or supabase is missing!');
        return null;
      }

      const { data, error } = await supabase
        .from('furniture')
        .insert({
          house_id: houseId, // ← ONLY these fields (NO user_id!)
          type,
          x,
          y: furnitureYToStorage(y),
          rotation: 0,
          props: {},
        })
        .select()
        .single();

      if (error) {
        console.error('❌ Supabase insert error:', error);
        alert('DB error: ' + error.message); // 🚨 temporary: shows exact problem on screen
        return null;
      }

      const item = asFurniture(data);
      setFurniture((prev) => {
        if (prev.some((f) => f.id === item.id)) return prev;
        return [...prev, item];
      });

      return item;
    },
    [houseId]
  );

  const moveFurniture = useCallback(
    async (id: string, x: number, y: number) => {
      if (!supabase) return;

      // Mark as dragging to ignore incoming updates
      draggingRef.current.add(id);

      // Keep the scene and React state aligned before the network round trip.
      setFurniture((prev) =>
        prev.map((item) => (item.id === id ? { ...item, x, y } : item))
      );

      const { error } = await supabase
        .from('furniture')
        .update({ x, y: furnitureYToStorage(y) })
        .eq('id', id);

      if (error) {
        console.error('Failed to move furniture:', error);
      }

      setTimeout(() => {
        draggingRef.current.delete(id);
      }, 500);
    },
    []
  );

  const rotateFurniture = useCallback(
    async (id: string, rotation: number) => {
      if (!supabase) return;

      const { error } = await supabase
        .from('furniture')
        .update({ rotation })
        .eq('id', id);

      if (error) {
        console.error('Failed to rotate furniture:', error);
        return;
      }

      setFurniture((prev) =>
        prev.map((item) => (item.id === id ? { ...item, rotation } : item))
      );
    },
    []
  );

  const deleteFurniture = useCallback(
    async (id: string) => {
      if (!supabase) return;

      const { error } = await supabase.from('furniture').delete().eq('id', id);

      if (error) {
        console.error('Failed to delete furniture:', error);
        return;
      }

      setFurniture((prev) => prev.filter((f) => f.id !== id));
    },
    []
  );

  return {
    furniture,
    loading,
    addFurniture,
    moveFurniture,
    rotateFurniture,
    deleteFurniture,
  };
}
