import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '../supabaseClient';
import type { Song } from '../types';
import { songLabel } from '../utils/serviceOrders';

type SongEntry = { label: string; search: string };

const BATCH_SIZE = 1000;
let library: Promise<SongEntry[]> | null = null;

// Lets "Ayeyi" find "Ayɛyi" on a keyboard without the Akan letters.
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/ɛ/g, 'e').replace(/ɔ/g, 'o').replace(/ŋ/g, 'n').replace(/['’`]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim();

const fetchLibrary = async (): Promise<SongEntry[]> => {
  const songs: Pick<Song, 'id' | 'collection' | 'code' | 'number' | 'title'>[] = [];
  for (let from = 0; ; from += BATCH_SIZE) {
    const { data, error } = await supabase.from('songs').select('id, collection, code, number, title')
      .order('number', { ascending: true }).order('id', { ascending: true }).range(from, from + BATCH_SIZE - 1);
    if (error) throw error;
    songs.push(...(data ?? []));
    if (!data || data.length < BATCH_SIZE) break;
  }
  return [...new Set(songs.map(songLabel))].map(label => ({ label, search: ` ${normalize(label)}` }));
};

const loadLibrary = () => {
  library ??= fetchLibrary().catch(error => {
    library = null; // try again next time
    throw error;
  });
  return library;
};

interface HymnInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  className: string;
}

const HymnInput: React.FC<HymnInputProps> = ({ id, value, onChange, className }) => {
  const [songs, setSongs] = useState<SongEntry[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    if (!open) return;
    let current = true;
    loadLibrary()
      .then(entries => { if (current) { setSongs(entries); setUnavailable(false); } })
      .catch(() => { if (current) setUnavailable(true); });
    return () => { current = false; };
  }, [open]);

  const matches = useMemo(() => {
    const words = normalize(value).split(' ').filter(Boolean);
    if (!open || !words.length) return [];
    // A number must match whole ("1" is hymn 1, not 10 or 100); words may be half typed.
    return songs.filter(song => words.every(word =>
      (/^\d+$/.test(word) ? `${song.search} `.includes(` ${word} `) : song.search.includes(` ${word}`)))).slice(0, 8);
  }, [songs, value, open]);

  const choose = (label: string) => {
    onChange(label);
    setOpen(false);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') setOpen(false);
    if (!matches.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(index => (index + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length);
    } else if (event.key === 'Enter' && matches[active]) {
      event.preventDefault();
      choose(matches[active].label);
    }
  };

  return (
    <div className="relative">
      <input id={id} type="text" role="combobox" autoComplete="off" aria-expanded={matches.length > 0}
        aria-controls={`${id}-options`} aria-activedescendant={matches[active] ? `${id}-option-${active}` : undefined}
        className={className} placeholder="Number or title, e.g. MHB 1" value={value}
        onChange={e => { onChange(e.target.value); setOpen(true); setActive(-1); }}
        onBlur={() => setOpen(false)} onKeyDown={onKeyDown} />
      {matches.length > 0 && (
        <ul id={`${id}-options`} role="listbox"
          className="absolute z-30 left-0 right-0 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 shadow-xl">
          {matches.map((song, index) => (
            <li key={song.label} id={`${id}-option-${index}`} role="option" aria-selected={index === active}
              onMouseDown={e => { e.preventDefault(); choose(song.label); }}
              className={`px-4 py-3 text-sm cursor-pointer text-slate-700 dark:text-slate-100 ${index === active ? 'bg-indigo-50 dark:bg-slate-700' : 'hover:bg-slate-50 dark:hover:bg-slate-700'}`}>
              {song.label}
            </li>
          ))}
        </ul>
      )}
      {open && unavailable && <p className="mt-1 text-xs text-slate-500">The hymn list could not load. You can still type the hymn.</p>}
    </div>
  );
};

export default HymnInput;
