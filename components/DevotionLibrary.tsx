import React, { useState } from 'react';
import { CalendarPlus, Check, Loader2, Search, Trash2 } from 'lucide-react';
import type { SavedDevotion } from '../services/devotionLibrary';
import type { DevotionLibraryState } from '../hooks/useDevotionLibrary';
import { comingWeek, type WeekPreparation } from '../hooks/useWeekPreparation';
import { describeStyle, type DevotionStyle } from '../utils/devotionStyles';

interface Props {
  library: DevotionLibraryState;
  week: WeekPreparation;
  style: DevotionStyle;
  today: string;
  onOpen: (row: SavedDevotion) => void;
}

const PAGE = 30;
const formatDay = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
});

export default function DevotionLibrary({ library, week, style, today, onOpen }: Props) {
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [notice, setNotice] = useState('');
  const days = comingWeek(today);
  const missing = days.filter(day => !library.find(day.date, day.scripture, style)).length;

  const words = query.trim().toLowerCase();
  const matches = library.items.filter(row => !words
    || [row.title, row.scripture, row.content, row.calendar_tag, formatDay(row.devotion_date)]
      .some(text => text?.toLowerCase().includes(words)));

  const remove = async (row: SavedDevotion) => {
    if (!window.confirm(`Delete “${row.title}” from your library? This cannot be undone.`)) return;
    setNotice('');
    try {
      await library.remove(row.id);
    } catch {
      setNotice('The devotion could not be deleted. Check your connection and try again.');
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-gray-800">The week ahead</h2>
            <p className="text-sm text-gray-500">{describeStyle(style)}</p>
          </div>
          {week.writing ? (
            <button type="button" onClick={week.stop} disabled={week.stopping}
              className="rounded-lg border border-gray-300 px-4 py-2 font-medium text-gray-700 disabled:opacity-60">
              {week.stopping ? 'Stopping after this one…' : 'Stop'}
            </button>
          ) : (
            <button type="button" onClick={() => week.start(days, style)} disabled={!missing || library.loading}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-60">
              <CalendarPlus className="h-4 w-4" />
              {!missing ? 'Week is ready' : missing === 7 ? 'Prepare the week' : `Prepare ${missing} more`}
            </button>
          )}
        </div>
        {week.writing && <p role="status" className="mt-3 text-sm text-gray-600">
          Writing {formatDay(week.writing)}. Keep this page open until the week is ready.</p>}
        {week.error && <p role="alert" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          {week.error} The days already written are saved.</p>}
        <ul className="mt-4 divide-y divide-gray-100">
          {days.map(day => {
            const saved = library.find(day.date, day.scripture, style);
            return (
              <li key={day.date} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <div className="text-xs font-semibold text-gray-500">{formatDay(day.date)}{day.importance !== 'normal' && ` · ${day.calendarTag}`}</div>
                  <div className="font-semibold text-gray-800">{saved?.title || day.theme}</div>
                  <div className="text-sm text-gray-500">{day.scripture}</div>
                </div>
                {saved ? (
                  <button type="button" onClick={() => onOpen(saved)}
                    className="flex items-center gap-1 rounded-lg px-3 py-2 font-medium text-blue-700 hover:bg-blue-50">
                    <Check className="h-4 w-4" /> Open
                  </button>
                ) : week.writing === day.date ? <Loader2 className="h-5 w-5 animate-spin text-blue-600" aria-label="Writing" />
                  : <span className="text-sm text-gray-400">Not written</span>}
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-gray-800">Saved devotions</h2>
          <label className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
            <input type="search" value={query} placeholder="Search your library" aria-label="Search your library"
              onChange={event => { setQuery(event.target.value); setShown(PAGE); }}
              className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-gray-900" />
          </label>
        </div>
        {!library.loading && !library.error && !library.synced && (
          <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            Some devotions are saved only on this device for now. They will be added to your account when the library is reachable.
          </p>
        )}
        {library.error && <p role="alert" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          {library.error} <button type="button" className="font-semibold underline" onClick={library.reload}>Try again</button></p>}
        {notice && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{notice}</p>}
        {library.loading && !library.items.length ? <p role="status" className="text-gray-500">Opening your library…</p>
          : !matches.length ? <p className="py-8 text-center text-gray-500">
              {words ? 'No saved devotion matches your search.' : 'Each devotion you generate will be saved here.'}</p>
          : (
            <ul className="grid gap-3">
              {matches.slice(0, shown).map(row => (
                <li key={row.id} className="flex items-center rounded-xl border border-gray-100 bg-white shadow-sm hover:border-blue-200">
                  <button type="button" onClick={() => onOpen(row)} className="flex-1 p-4 text-left">
                    <span className="block text-xs font-semibold text-gray-500">{formatDay(row.devotion_date)}</span>
                    <span className="block text-lg font-bold text-gray-800">{row.title}</span>
                    <span className="block text-sm text-gray-600">{row.scripture}</span>
                    <span className="block text-xs text-gray-500">{describeStyle(row)}
                      {row.language !== 'en' && !row.reviewed && ' · Wording not checked yet'}</span>
                  </button>
                  <button type="button" onClick={() => remove(row)} aria-label={`Delete ${row.title}`}
                    className="m-2 rounded-lg p-3 text-gray-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-5 w-5" /></button>
                </li>
              ))}
            </ul>
          )}
        {matches.length > shown && <button type="button" onClick={() => setShown(shown + PAGE)}
          className="mt-4 w-full rounded-lg border border-gray-300 bg-white py-3 font-medium text-gray-700">Show more</button>}
      </section>
    </div>
  );
}
