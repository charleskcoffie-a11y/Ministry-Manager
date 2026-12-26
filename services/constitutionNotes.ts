import { supabase } from '../supabaseClient';
import { isConnectionError, shouldUseSavedCopy } from '../utils/connection';
import { fetchAllRows } from './fetchAllRows';

/**
 * Each person's notes and favourites on the constitution. The table is created by sql/constitution_notes.sql.
 * A copy is kept on the device, so they open without internet. Changes that could not be saved, because there
 * is no internet or no table yet, wait on the device and are sent the next time the page opens.
 */

export type DocumentVersion = 'main' | 'draft';

export interface ConstitutionNote {
  id: string;
  version: DocumentVersion;
  passage_id: string;
  is_favorite: boolean;
  note: string;
  label: string | null;
  /** The start of the passage, to find it again if the document is replaced. */
  excerpt: string;
  created_at: string;
  updated_at: string;
}

export type SaveState = 'saved' | 'device-only' | 'offline';

const TABLE = 'constitution_notes';
const LAST_USER_KEY = 'ministryManager.constitutionNotes.user';
const OLD_BOOKMARKS_KEY = 'standing_orders_doc_bookmarks_v1';

const savedKey = (userId: string) => `ministryManager.constitutionNotes.${userId}`;
const unsavedNotesKey = (userId: string) => `${savedKey(userId)}.unsaved`;
const removedKey = (userId: string) => `${savedKey(userId)}.removed`;

const isMissingTable = (error: unknown) =>
  ['PGRST205', '42P01'].includes(String((error as { code?: string } | null)?.code ?? ''));

const readList = <T>(key: string): T[] | null => {
  try {
    const list = JSON.parse(localStorage.getItem(key) ?? 'null');
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
};

const writeList = (key: string, list: unknown[]) => localStorage.setItem(key, JSON.stringify(list));

const noteKey = ({ version, passage_id }: Pick<ConstitutionNote, 'version' | 'passage_id'>) => `${version}:${passage_id}`;

const without = (list: ConstitutionNote[], note: ConstitutionNote) =>
  list.filter((other) => noteKey(other) !== noteKey(note));

const getUserId = async () => {
  const { data: { session } } = await supabase.auth.getSession();
  if (session) {
    localStorage.setItem(LAST_USER_KEY, session.user.id);
    return session.user.id;
  }
  // Without internet the app can open with no session.
  return localStorage.getItem(LAST_USER_KEY) ?? 'local';
};

/** Bookmarks made on this device before notes had their own table, shown until the table exists. */
const readOldBookmarks = (): ConstitutionNote[] =>
  (readList<Record<string, any>>(OLD_BOOKMARKS_KEY) ?? [])
    .filter((item) => item?.id && item?.text)
    .map((item) => ({
      id: crypto.randomUUID(),
      version: item.version === 'draft' ? 'draft' : 'main',
      passage_id: String(item.id).replace(/-so-match-\d+$/, ''),
      is_favorite: true,
      note: String(item.note ?? ''),
      label: item.soLabel ?? null,
      excerpt: String(item.text).slice(0, 300),
      created_at: item.createdAt ?? new Date().toISOString(),
      updated_at: item.createdAt ?? new Date().toISOString(),
    }));

const readDevice = (userId: string) => readList<ConstitutionNote>(savedKey(userId)) ?? readOldBookmarks();

/** Sends the changes waiting on this device. A change stays on the list until the database has it. */
const sendWaiting = async (userId: string) => {
  const unsaved = readList<ConstitutionNote>(unsavedNotesKey(userId)) ?? [];
  if (unsaved.length > 0) {
    // Notes read from the database carry a user_id. Rows sent together must have the same fields, or the
    // missing ones are sent as null.
    const rows = unsaved.map((note) => ({ ...note, user_id: userId }));
    const { error } = await supabase.from(TABLE).upsert(rows, { onConflict: 'user_id,version,passage_id' });
    if (error) throw error;
    writeList(unsavedNotesKey(userId), []);
  }

  for (const note of readList<ConstitutionNote>(removedKey(userId)) ?? []) {
    const { error } = await supabase.from(TABLE).delete().eq('version', note.version).eq('passage_id', note.passage_id);
    if (error) throw error;
    writeList(removedKey(userId), without(readList<ConstitutionNote>(removedKey(userId)) ?? [], note));
  }
};

const describeFailure = (error: unknown): SaveState => {
  if (isMissingTable(error)) return 'device-only';
  if (isConnectionError(error)) return 'offline';
  throw error;
};

// One change at a time, so a slow request can't overwrite a later one.
let queue: Promise<unknown> = Promise.resolve();
const inOrder = <T>(run: () => Promise<T>): Promise<T> => {
  const result = queue.then(run, run);
  queue = result.catch(() => undefined);
  return result;
};

/** The notes on this device, for showing at once and when the database can't be read. */
export const loadDeviceNotes = async () => readDevice(await getUserId());

export const loadConstitutionNotes = () =>
  inOrder(async (): Promise<{ notes: ConstitutionNote[]; state: SaveState }> => {
    const userId = await getUserId();
    if (shouldUseSavedCopy()) return { notes: readDevice(userId), state: 'offline' };
    try {
      await sendWaiting(userId);
      const notes = await fetchAllRows<ConstitutionNote>(TABLE);
      writeList(savedKey(userId), notes);
      return { notes, state: 'saved' };
    } catch (error) {
      return { notes: readDevice(userId), state: describeFailure(error) };
    }
  });

/** Saves a note, or removes it when it is neither a favourite nor has any text. */
export const saveConstitutionNote = (note: ConstitutionNote) =>
  inOrder(async (): Promise<SaveState> => {
    const userId = await getUserId();
    const isRemoved = !note.is_favorite && !note.note;
    const add = (list: ConstitutionNote[], wanted: boolean) => (wanted ? [note, ...without(list, note)] : without(list, note));

    writeList(savedKey(userId), add(readDevice(userId), !isRemoved));
    writeList(unsavedNotesKey(userId), add(readList(unsavedNotesKey(userId)) ?? [], !isRemoved));
    writeList(removedKey(userId), add(readList(removedKey(userId)) ?? [], isRemoved));

    if (shouldUseSavedCopy()) return 'offline';
    try {
      await sendWaiting(userId);
      return 'saved';
    } catch (error) {
      return describeFailure(error);
    }
  });
