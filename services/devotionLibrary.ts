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

export async function currentOwner(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Please sign in again.');
  return data.session.user.id;
}

const deviceKey = (owner: string) => `devotion-library:${owner}`;
// Before sql/devotions.sql has been run, saved rows are only on this device.
const isTableMissing = (error: { code: string }) => ['PGRST205', '42P01'].includes(error.code);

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

// Naming the owner makes the database refuse the rows if someone else has signed in meanwhile.
async function upload(owner: string, rows: SavedDevotion[]): Promise<boolean> {
  const key = deviceKey(owner);
  const { error } = await supabase.from('devotions').upsert(rows.map(row => ({ ...row, user_id: owner })));
  if (error) {
    console.warn('Devotions are waiting on this device:', error.message);
    return false;
  }
  // Keep any row that was changed again while this upload was running.
  const sent = new Map(rows.map(row => [row.id, row.updated_at]));
  writeWaiting(key, readWaiting(key).filter(row => sent.get(row.id) !== row.updated_at));
  return true;
}

export async function listDevotions(owner: string): Promise<{ items: SavedDevotion[]; synced: boolean; readable: boolean }> {
  const key = deviceKey(owner);
  let readable = true;
  const waiting = readWaiting(key);
  let synced = !waiting.length || await upload(owner, waiting);

  const items = new Map<string, SavedDevotion>();
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('devotions').select('*')
      .order('devotion_date', { ascending: false }).order('id').range(from, from + PAGE - 1);
    if (error) {
      console.warn('The devotion library could not be read:', error.message);
      synced = false;
      readable = isTableMissing(error);
      break;
    }
    for (const { user_id: _, ...row } of data) items.set(row.id, row as SavedDevotion);
    if (data.length < PAGE) break;
  }
  for (const row of readWaiting(key)) items.set(row.id, row);
  return { items: [...items.values()], synced, readable };
}

/** Saves on the device first, so a devotion is never lost. Returns whether the database has it too. */
export async function saveDevotion(owner: string, row: SavedDevotion): Promise<boolean> {
  const key = deviceKey(owner);
  writeWaiting(key, [...readWaiting(key).filter(other => other.id !== row.id), row]);
  return upload(owner, [row]);
}

export async function deleteDevotion(owner: string, id: string): Promise<void> {
  const key = deviceKey(owner);
  const waiting = readWaiting(key);
  const { error } = await supabase.from('devotions').delete().eq('id', id);
  if (error && !isTableMissing(error)) throw error;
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
