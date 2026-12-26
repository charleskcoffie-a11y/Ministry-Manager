import { useCallback, useEffect, useRef, useState } from 'react';
import type { DevotionalResponse } from '../services/geminiService';
import { deleteDevotion, listDevotions, saveDevotion, toSaved, type SavedDevotion } from '../services/devotionLibrary';
import type { DevotionStyle } from '../utils/devotionStyles';

const LOAD_WAIT_MS = 5000;

export function useDevotionLibrary() {
  const [items, setItems] = useState<SavedDevotion[]>([]);
  const [loading, setLoading] = useState(true);
  const [synced, setSynced] = useState(true);
  const [error, setError] = useState('');
  const current = useRef<SavedDevotion[]>([]);
  const loaded = useRef<Promise<void>>(Promise.resolve());

  const show = (next: SavedDevotion[]) => {
    current.current = [...next].sort((a, b) =>
      b.devotion_date.localeCompare(a.devotion_date) || b.updated_at.localeCompare(a.updated_at));
    setItems(current.current);
  };

  const reload = useCallback(() => {
    setLoading(true);
    setError('');
    loaded.current = listDevotions().then(result => {
      // Keep anything saved while the list was loading.
      const listed = new Set(result.items.map(row => row.id));
      show([...result.items, ...current.current.filter(row => !listed.has(row.id))]);
      setSynced(result.synced);
    }).catch(reason => {
      setError((reason as Error).message || 'Your library could not be opened.');
    }).finally(() => setLoading(false));
  }, []);

  useEffect(reload, [reload]);

  /** Waits for the list, but not for long, so a slow connection cannot block reading. */
  const ready = useCallback(() => Promise.race([
    loaded.current, new Promise<void>(resolve => setTimeout(resolve, LOAD_WAIT_MS)),
  ]), []);

  const find = useCallback((date: string, scripture: string, style: DevotionStyle) => current.current
    .filter(row => row.devotion_date === date && row.scripture === scripture && row.length === style.length
      && row.audience === style.audience && row.language === style.language)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0], []);

  const save = useCallback(async (devotion: DevotionalResponse, existing?: SavedDevotion, reviewed = false) => {
    const row = { ...toSaved(devotion, existing), reviewed: reviewed || existing?.reviewed || false };
    setSynced(await saveDevotion(row));
    show([row, ...current.current.filter(other => other.id !== row.id)]);
    return row;
  }, []);

  const remove = useCallback(async (id: string) => {
    await deleteDevotion(id);
    show(current.current.filter(row => row.id !== id));
  }, []);

  return { items, loading, synced, error, reload, ready, find, save, remove };
}

export type DevotionLibraryState = ReturnType<typeof useDevotionLibrary>;
