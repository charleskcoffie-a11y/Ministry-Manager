import { supabase } from '../supabaseClient';
import type { DevotionalResponse } from './geminiService';
import { defaultStyle, type DevotionStyle } from '../utils/devotionStyles';

export interface SavedDevotion extends DevotionStyle {
  id: string;
  devotion_date: string;
  title: string;
  scripture: string;
  content: string;
  reflection_question: string;
  prayer: string;
  card_reflection: string | null;
  season_id: string | null;
  calendar_tag: string | null;
  reviewed: boolean;
  created_at: string;
  updated_at: string;
}

const PAGE = 1000;

async function deviceKey() {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Please sign in again.');
  return `devotion-library:${data.session.user.id}`;
}

// Rows wait here until the database accepts them, for example while offline.
function readWaiting(key: string): SavedDevotion[] {
  try {
    const rows = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

function writeWaiting(key: string, rows: SavedDevotion[]) {
  if (rows.length) localStorage.setItem(key, JSON.stringify(rows));
  else localStorage.removeItem(key);
}

async function upload(key: string, rows: SavedDevotion[]): Promise<boolean> {
  const { error } = await supabase.from('devotions').upsert(rows);
  if (error) {
    console.warn('Devotions are waiting on this device:', error.message);
    return false;
  }
  // Keep any row that was changed again while this upload was running.
  const sent = new Map(rows.map(row => [row.id, row.updated_at]));
  writeWaiting(key, readWaiting(key).filter(row => sent.get(row.id) !== row.updated_at));
  return true;
}

export async function listDevotions(): Promise<{ items: SavedDevotion[]; synced: boolean }> {
  const key = await deviceKey();
  const waiting = readWaiting(key);
  let synced = !waiting.length || await upload(key, waiting);

  const items = new Map<string, SavedDevotion>();
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('devotions').select('*')
      .order('devotion_date', { ascending: false }).order('id').range(from, from + PAGE - 1);
    if (error) {
      console.warn('The devotion library could not be read:', error.message);
      synced = false;
      break;
    }
    for (const { user_id: _, ...row } of data) items.set(row.id, row as SavedDevotion);
    if (data.length < PAGE) break;
  }
  for (const row of readWaiting(key)) items.set(row.id, row);
  return { items: [...items.values()], synced };
}

/** Saves on the device first, so a devotion is never lost. Returns whether the database has it too. */
export async function saveDevotion(row: SavedDevotion): Promise<boolean> {
  const key = await deviceKey();
  writeWaiting(key, [...readWaiting(key).filter(other => other.id !== row.id), row]);
  return upload(key, [row]);
}

export async function deleteDevotion(id: string): Promise<void> {
  const key = await deviceKey();
  const waiting = readWaiting(key);
  const { error } = await supabase.from('devotions').delete().eq('id', id);
  // Before the table is created, every saved row is only on this device.
  const noTable = error && ['PGRST205', '42P01'].includes(error.code);
  if (error && !noTable) throw error;
  writeWaiting(key, waiting.filter(row => row.id !== id));
}

export function toSaved(devotion: DevotionalResponse, existing?: SavedDevotion): SavedDevotion {
  const now = new Date().toISOString();
  const style = devotion.style || defaultStyle;
  return {
    id: existing?.id || crypto.randomUUID(),
    devotion_date: devotion.date,
    title: devotion.title,
    scripture: devotion.scripture,
    content: devotion.content,
    reflection_question: devotion.reflectionQuestion,
    prayer: devotion.prayer,
    card_reflection: devotion.cardReflection || null,
    season_id: devotion.seasonId || null,
    calendar_tag: devotion.calendarTag || null,
    length: style.length, audience: style.audience, language: style.language,
    reviewed: existing?.reviewed || false,
    created_at: existing?.created_at || now,
    updated_at: now,
  };
}

export function fromSaved(row: SavedDevotion): DevotionalResponse {
  return {
    date: row.devotion_date,
    title: row.title,
    scripture: row.scripture,
    content: row.content,
    reflectionQuestion: row.reflection_question,
    prayer: row.prayer,
    cardReflection: row.card_reflection || undefined,
    seasonId: row.season_id || undefined,
    calendarTag: row.calendar_tag || undefined,
    style: { length: row.length, audience: row.audience, language: row.language },
  };
}
