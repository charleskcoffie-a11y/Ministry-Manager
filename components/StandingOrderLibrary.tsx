import * as React from 'react';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Lightbulb, Loader2, Search, Star } from 'lucide-react';
import { explainStandingOrder } from '../services/geminiService';
import { getOfflineStandingOrders } from '../services/offlineLibrary';
import { supabase } from '../supabaseClient';
import type { StandingOrder } from '../types';
import { shouldUseSavedCopy } from '../utils/connection';
import { parseSoNumber } from '../utils/constitutionSearch';

const buttonClass =
  'inline-flex min-h-11 items-center gap-2 rounded-full border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700';

/** Standing Orders entered one by one, for when no constitution document has been uploaded. */
const StandingOrderLibrary = () => {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const [orders, setOrders] = useState<StandingOrder[] | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<{ id: string; text: string | null } | null>(null);

  const load = useCallback(async () => {
    const { data, error } = shouldUseSavedCopy()
      ? { data: null, error: null }
      : await supabase.from('standing_orders').select('*').order('code', { ascending: true });
    setOrders(!error && data ? data : (await getOfflineStandingOrders()) ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleFavorite = async (order: StandingOrder) => {
    const is_favorite = !order.is_favorite;
    setOrders((current) => (current ?? []).map((other) => (other.id === order.id ? { ...other, is_favorite } : other)));
    const { error } = await supabase.from('standing_orders').update({ is_favorite }).eq('id', order.id);
    if (error) {
      console.error('Could not save the favourite:', error);
      void load();
    }
  };

  const explain = async (order: StandingOrder) => {
    setExplanation({ id: order.id, text: null });
    const text = (await explainStandingOrder(order.code, order.content)) || 'Could not generate an explanation right now.';
    setExplanation((current) => (current?.id === order.id ? { id: order.id, text } : current));
  };

  const soNumber = parseSoNumber(query);
  const words = query.trim().toLowerCase();
  const visible = (orders ?? []).filter((order) => {
    if (favoritesOnly && !order.is_favorite) return false;
    if (soNumber !== null) return Number(order.code.match(/\d+/)?.[0]) === soNumber;
    return `${order.code} ${order.title} ${order.content}`.toLowerCase().includes(words);
  });

  return (
    <div className="mx-auto max-w-4xl space-y-4 pb-12">
      <h1 className="font-serif text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">Standing Orders</h1>
      <div className="relative">
        <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-500" />
        <input
          type="text"
          aria-label="Search Standing Orders"
          placeholder="S.O 15, a word or a phrase"
          value={query}
          onChange={(event) => setParams(event.target.value ? { q: event.target.value } : {}, { replace: true })}
          className="w-full rounded-xl border border-stone-300 bg-white py-3.5 pl-12 pr-4 text-base text-stone-900 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-amber-500 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
        />
      </div>
      <button onClick={() => setFavoritesOnly(!favoritesOnly)} aria-pressed={favoritesOnly} className={buttonClass}>
        <Star className={`h-4 w-4 ${favoritesOnly ? 'fill-amber-500 text-amber-600' : ''}`} /> Favourites only
      </button>

      {orders === null && <Loader2 aria-label="Loading" className="mx-auto mt-10 h-8 w-8 animate-spin text-stone-600" />}
      {orders !== null && visible.length === 0 && (
        <p className="py-10 text-center text-stone-700 dark:text-slate-200">
          {orders.length === 0 ? 'No constitution has been uploaded yet. Add one in Settings.' : 'Nothing found.'}
        </p>
      )}
      <ul className="space-y-3">
        {visible.map((order) => (
          <li key={order.id} className="rounded-2xl border border-stone-200 bg-white px-4 py-4 dark:border-slate-700 dark:bg-slate-800">
            <button onClick={() => setOpenId(openId === order.id ? null : order.id)} aria-expanded={openId === order.id} className="w-full text-left">
              <span className="text-sm font-semibold text-stone-600 dark:text-slate-300">{order.code}</span>
              <span className="block font-serif text-lg font-bold text-slate-900 dark:text-white">{order.title}</span>
              <span className={`mt-1 block whitespace-pre-wrap font-serif text-base leading-7 text-stone-800 dark:text-slate-100 ${openId === order.id ? '' : 'line-clamp-2'}`}>{order.content}</span>
            </button>
            {openId === order.id && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => toggleFavorite(order)} aria-pressed={order.is_favorite} className={buttonClass}>
                  <Star className={`h-4 w-4 ${order.is_favorite ? 'fill-amber-500 text-amber-600' : ''}`} />
                  {order.is_favorite ? 'Remove favourite' : 'Add to favourites'}
                </button>
                <button onClick={() => explain(order)} disabled={explanation?.id === order.id && explanation.text === null} className={buttonClass}>
                  <Lightbulb className="h-4 w-4" /> Explain
                </button>
              </div>
            )}
            {openId === order.id && explanation?.id === order.id && (
              <p aria-live="polite" className="mt-3 whitespace-pre-wrap rounded-xl bg-stone-50 px-4 py-3 text-stone-800 dark:bg-slate-900 dark:text-slate-100">
                {explanation.text ?? 'Explaining this Standing Order'}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default StandingOrderLibrary;
