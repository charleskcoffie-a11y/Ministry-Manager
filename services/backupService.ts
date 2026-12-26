import { supabase } from '../supabaseClient';
import { buildBackupHtml, type BackupSection } from '../utils/backupHtml';
import { loadConstitutionNotes } from './constitutionNotes';
import { fetchAllRows } from './fetchAllRows';

type Row = Record<string, unknown>;

interface BackupTable {
  table: string;
  label: string;
  titleField?: string;
  dateField?: string;
  orderBy?: string;
  /** Rows of another table shown inside their parent, such as visits inside a member. */
  parent?: { table: string; key: string };
  /** Where rows are kept on this device until the table is added to the database. */
  deviceKey?: (userId: string) => string;
  /** Reads the rows in place of the table. */
  load?: () => Promise<Row[]>;
}

// This sends changes waiting on the device first, or includes them if they can't be sent.
const loadConstitutionNoteRows = async (): Promise<Row[]> =>
  (await loadConstitutionNotes()).notes.map((note) => ({ ...note }));

const COUNSELING_TABLE: BackupTable = {
  table: 'counseling_sessions', label: 'Counseling notes', titleField: 'initials', dateField: 'created_at',
};

const TABLES: BackupTable[] = [
  { table: 'sermons', label: 'Sermons', titleField: 'title', dateField: 'date_to_preach' },
  { table: 'sermon_talk_notes', label: 'Sermon notes', titleField: 'sermon_title', dateField: 'note_date' },
  { table: 'sermon_talk_points', label: 'Main points', titleField: 'main_point', parent: { table: 'sermon_talk_notes', key: 'note_id' } },
  { table: 'service_plans', label: 'Service plans', titleField: 'title', dateField: 'service_date', deviceKey: (userId) => `ministryManager.servicePlans.${userId}` },
  { table: 'devotions', label: 'Devotions', titleField: 'title', dateField: 'devotion_date', deviceKey: (userId) => `devotion-library:${userId}` },
  { table: 'ideas', label: 'Ideas journal', titleField: 'title', dateField: 'idea_date' },
  { table: 'diary_entries', label: 'Diary', titleField: 'title', dateField: 'entry_date' },
  { table: 'meeting_minutes', label: 'Meeting minutes', titleField: 'meeting_title', dateField: 'meeting_datetime' },
  { table: 'tasks', label: 'Tasks', titleField: 'title', dateField: 'task_date' },
  { table: 'reminders', label: 'Reminders', titleField: 'title', dateField: 'start_date' },
  { table: 'church_programs', label: 'Church programs', titleField: 'activity_description', dateField: 'date' },
  { table: 'church_members', label: 'Members', titleField: 'full_name' },
  { table: 'member_bereavements', label: 'Bereavements', parent: { table: 'church_members', key: 'member_id' } },
  { table: 'member_visits', label: 'Visits', parent: { table: 'church_members', key: 'member_id' } },
  { table: 'constitution_notes', label: 'Constitution notes and favourites', titleField: 'label', dateField: 'updated_at', load: loadConstitutionNoteRows },
  { table: 'book_of_worship_notes', label: 'Book of Worship notes', orderBy: 'section_id' },
  { table: 'book_of_worship_annotations', label: 'Book of Worship highlights', dateField: 'created_at' },
];

const isMissingTable = (error: unknown) =>
  ['PGRST205', '42P01'].includes(String((error as { code?: string } | null)?.code ?? ''));

const readDeviceRows = (key: string): Row[] => {
  try {
    const rows = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
};

const loadTable = async ({ table, orderBy, deviceKey, load }: BackupTable, userId: string): Promise<Row[]> => {
  if (load) return load();

  let rows: Row[] = [];
  try {
    rows = await fetchAllRows<Row>(table, orderBy);
  } catch (error) {
    // Some features are switched on by adding their table later, so a missing one has nothing to save.
    if (!isMissingTable(error)) throw new Error(`Could not read "${table}": ${(error as Error).message}`);
  }

  const savedIds = new Set(rows.map((row) => row.id));
  const deviceRows = deviceKey ? readDeviceRows(deviceKey(userId)).filter((row) => !savedIds.has(row.id)) : [];
  return [...rows, ...deviceRows];
};

const loadFavoriteHymns = async (): Promise<Row[]> => {
  const { data, error } = await supabase
    .from('songs')
    .select('id,collection,code,number,title')
    .eq('is_favorite', true)
    .order('id');
  if (error) throw new Error(`Could not read favorite hymns: ${error.message}`);
  return data ?? [];
};

const loadConstitutionBookmarks = async (): Promise<Row[]> => {
  const { data, error } = await supabase
    .from('uploaded_documents')
    .select('content')
    .eq('id', 'standing_orders_bookmarks')
    .maybeSingle();
  if (error) throw new Error(`Could not read constitution bookmarks: ${error.message}`);
  return Array.isArray(data?.content) ? data.content : [];
};

export interface Backup {
  file: File;
  counts: { label: string; count: number }[];
}

/**
 * Collects the user's records into one web page that opens in any browser.
 * Call with includeCounseling only after the user has entered their PIN.
 */
export const createBackup = async (includeCounseling: boolean): Promise<Backup> => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Please sign in again.');

  const tables = includeCounseling ? [...TABLES, COUNSELING_TABLE] : TABLES;
  const [tableRows, favoriteHymns, bookmarks] = await Promise.all([
    Promise.all(tables.map((table) => loadTable(table, session.user.id))),
    loadFavoriteHymns(),
    loadConstitutionBookmarks(),
  ]);

  const data: Record<string, Row[]> = {};
  tables.forEach(({ table }, index) => {
    // Counseling follow-ups name the person and the case, so they need the PIN too.
    data[table] = includeCounseling
      ? tableRows[index]
      : tableRows[index].filter((row) => row.category !== 'Counseling');
  });
  data.favorite_hymns = favoriteHymns;
  data.constitution_bookmarks = bookmarks;

  const sections: BackupSection[] = tables
    .filter((table) => !table.parent)
    .map((table) => ({
      ...table,
      rows: data[table.table],
      children: tables
        .filter((child) => child.parent?.table === table.table)
        .map((child) => ({ label: child.label, titleField: child.titleField, key: child.parent!.key, rows: data[child.table] })),
    }));
  sections.push(
    { label: 'Favorite hymns', titleField: 'title', rows: favoriteHymns },
    { label: 'Constitution bookmarks', titleField: 'soLabel', dateField: 'createdAt', rows: bookmarks }
  );

  const createdAt = new Date();
  const html = buildBackupHtml({ createdAt, includeCounseling, sections, data });
  const day = [createdAt.getFullYear(), createdAt.getMonth() + 1, createdAt.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');

  return {
    file: new File([html], `ministry-manager-backup-${day}.html`, { type: 'text/html' }),
    counts: sections.map(({ label, rows }) => ({ label, count: rows.length })).filter(({ count }) => count > 0),
  };
};
