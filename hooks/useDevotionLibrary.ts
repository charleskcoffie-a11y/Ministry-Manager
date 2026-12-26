import { useCallback, useEffect, useRef, useState } from 'react';
import type { DevotionalResponse } from '../services/geminiService';
import { currentOwner, deleteDevotion, listDevotions, saveDevotion, toSaved, type SavedDevotion } from '../services/devotionLibrary';
import type { DevotionStyle } from '../utils/devotionStyles';

const LOAD_WAIT_MS = 5000;

export function useDevotionLibrary() {
  const [items, setItems] = useState<SavedDevotion[]>([]);
  const [loading, setLoading] = useState(true);
  const [synced, setSynced] = useState(true);
  const [error, setError] = useState('');
  const current = useRef<SavedDevotion[]>([]);
  const loaded = useRef<Promise<boolean>>(Promise.resolve(false));
  // The person who opened the page owns everything written from it, even if it finishes after they sign out.
  const owner = useRef<Promise<string> | null>(null);
  const getOwner = () => owner.current ||= currentOwner().catch(reason => {
    owner.current = null;
    throw reason;
  });

  const show = (next: SavedDevotion[]) => {
    current.current = [...next].sort((a, b) =>
      b.devotion_date.localeCompare(a.devotion_date) || b.updated_at.localeCompare(a.updated_at));
    setItems(current.current);
  };

  const reload = useCallback(() => {
    setLoading(true);
    setError('');
    loaded.current = getOwner().then(listDevotions).then(result => {
      // Keep anything saved while the list was loading.
      const listed = new Set(result.items.map(row => row.id));
      show([...result.items, ...current.current.filter(row => !listed.has(row.id))]);
      setSynced(result.synced);
      if (!result.readable) setError('Your saved devotions could not be loaded. Check your connection.');
      return result.readable;
    }).catch(reason => {
      setError((reason as Error).message || 'Your library could not be opened.');
      return false;
    }).finally(() => setLoading(false));
  }, []);

  useEffect(reload, [reload]);

  /** Whether the list is loaded, trying once more if it failed. Does not wait long, so a slow connection cannot block reading. */
  const ready = useCallback(async () => {
    const wait = () => Promise.race([
      loaded.current, new Promise<boolean>(resolve => setTimeout(() => resolve(false), LOAD_WAIT_MS)),
    ]);
    if (await wait()) return true;
    reload();
    return wait();
  }, [reload]);

  const find = useCallback((date: string, scripture: string, style: DevotionStyle) => current.current
    .filter(row => row.devotion_date === date && row.scripture === scripture && row.length === style.length
      && row.audience === style.audience && row.language === style.language)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0], []);

  const save = useCallback(async (devotion: DevotionalResponse, existing?: SavedDevotion, reviewed = false) => {
    const row = { ...toSaved(devotion, existing), reviewed: reviewed || existing?.reviewed || false };
    setSynced(await saveDevotion(await getOwner(), row));
    show([row, ...current.current.filter(other => other.id !== row.id)]);
    return row;
  }, []);

  const remove = useCallback(async (id: string) => {
    await deleteDevotion(await getOwner(), id);
    show(current.current.filter(row => row.id !== id));
  }, []);

  return { items, loading, synced, error, reload, ready, find, save, remove };
}

export type DevotionLibraryState = ReturnType<typeof useDevotionLibrary>;
