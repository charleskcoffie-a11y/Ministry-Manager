import type { DiaryEntry, Idea, Sermon, SermonNote, SermonPoint, Song, StandingOrder } from '../types';
import { supabase } from '../supabaseClient';
import { buildConstitutionIndex, type ConstitutionIndex } from '../utils/constitutionSearch';
import { indexEntry, type IndexedEntry, type SearchEntry } from '../utils/recordSearch';
import { dedupeSongs } from '../utils/songs';
import { fetchAllRows } from './fetchAllRows';
import { getOfflineDocuments, getOfflineSongs, getOfflineStandingOrders, type SavedDocument } from './offlineLibrary';

export interface SearchGroup {
  label: string;
  entries: IndexedEntry[];
  failed: boolean;
}

// Every text field of a record, leaving out ids and timestamps.
const HIDDEN_FIELDS = new Set(['id', 'user_id', 'note_id', 'created_at', 'updated_at', 'service_hymns', 'point_number', 'is_private']);

const collectText = (value: unknown): string[] => {
  if (typeof value === 'string') {
    const text = value.trim();
    return text && !/^\d{4}-\d{2}-\d{2}(T[\d:.+Z-]*)?$/.test(text) ? [text] : [];
  }
  if (Array.isArray(value)) return value.flatMap(collectText);
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, item]) => (HIDDEN_FIELDS.has(key) ? [] : collectText(item)));
  }
  return [];
};

const recordText = (record: object, titleField: string) => {
  const { [titleField]: _title, ...rest } = record as Record<string, unknown>;
  return collectText(rest).join('\n');
};

const formatDate = (value?: string | null) => {
  if (!value) return undefined;
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime())
    ? undefined
    : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

const openRecord = (path: string, id: string) => ({ path, state: { openRecordId: id } });

const loadSermons = async (): Promise<SearchEntry[]> =>
  (await fetchAllRows<Sermon>('sermons')).map((sermon) => ({
    id: sermon.id,
    title: sermon.title || 'Untitled sermon',
    body: recordText(sermon, 'title'),
    detail: [sermon.main_scripture, formatDate(sermon.date_to_preach || sermon.created_at)].filter(Boolean).join(' · '),
    target: openRecord('/sermons', sermon.id),
  }));

const loadSermonNotes = async (): Promise<SearchEntry[]> => {
  const [notes, points] = await Promise.all([
    fetchAllRows<SermonNote>('sermon_talk_notes'),
    fetchAllRows<SermonPoint>('sermon_talk_points'),
  ]);
  return notes.map((note) => ({
    id: note.id,
    title: note.sermon_title || 'Untitled note',
    body: recordText({ ...note, points: points.filter((point) => point.note_id === note.id) }, 'sermon_title'),
    detail: [note.preacher, formatDate(note.note_date)].filter(Boolean).join(' · '),
    target: openRecord('/sermon-notes', note.id),
  }));
};

const loadIdeas = async (): Promise<SearchEntry[]> =>
  (await fetchAllRows<Idea>('ideas')).map((idea) => ({
    id: idea.id,
    title: idea.title || idea.note.split('\n')[0].slice(0, 80),
    body: [idea.note, idea.place].filter(Boolean).join('\n'),
    detail: formatDate(idea.idea_date),
    target: openRecord('/ideas', idea.id),
  }));

const loadMeetings = async (): Promise<SearchEntry[]> =>
  (await fetchAllRows<{ id: string; meeting_title: string; meeting_datetime: string; minutes_json: object | null }>('meeting_minutes'))
    .map((meeting) => ({
      id: meeting.id,
      title: meeting.meeting_title || 'Untitled meeting',
      body: recordText(meeting.minutes_json ?? {}, 'meetingTitle'),
      detail: formatDate(meeting.meeting_datetime),
      target: openRecord('/meetings', meeting.id),
    }));

const loadDiary = async (): Promise<SearchEntry[]> =>
  (await fetchAllRows<DiaryEntry>('diary_entries')).map((entry) => ({
    id: entry.id,
    title: entry.title,
    body: [entry.body, entry.scripture_ref, entry.prayer_response, entry.category].filter(Boolean).join('\n'),
    detail: formatDate(entry.entry_date),
    isPrivate: entry.is_private,
    target: openRecord('/diary', entry.id),
  }));

const loadHymns = async (): Promise<SearchEntry[]> => {
  const songs = (await getOfflineSongs()) ?? (await fetchAllRows<Song>('songs'));
  return dedupeSongs(songs).map((song) => ({
    id: String(song.id),
    title: song.title,
    body: song.lyrics ?? '',
    detail: song.code || [song.collection, song.number].filter(Boolean).join(' '),
    keys: [
      song.code,
      song.author ?? '',
      ...(song.number ? [`${song.collection} ${song.number}`, `hymn ${song.number}`, String(song.number)] : []),
    ].filter(Boolean),
    target: {
      path: '/hymnal',
      state: {
        hymnSelection: {
          songId: song.id,
          collection: song.collection,
          code: song.code,
          number: song.number,
          title: song.title,
          targetTab: 'all',
        },
      },
    },
  }));
};

const loadConstitution = async (): Promise<SearchEntry[]> => {
  let documents = await getOfflineDocuments();
  if (!documents.length) {
    const { data, error } = await supabase
      .from('uploaded_documents')
      .select('id,filename,content')
      .in('id', ['standing_orders', 'standing_orders_draft']);
    if (error) throw error;
    documents = (data ?? []) as SavedDocument[];
  }

  const contentOf = (id: string) => {
    const content = documents.find((document) => document.id === id)?.content;
    return Array.isArray(content) ? content : [];
  };
  const main = buildConstitutionIndex(contentOf('standing_orders'));
  // The constitution page gives draft passages this prefix when it loads them.
  const draft = buildConstitutionIndex(
    contentOf('standing_orders_draft').map((passage) => ({
      ...passage,
      id: passage.id.startsWith('draft-') ? passage.id : `draft-${passage.id}`,
    })),
    main
  );

  const toEntries = (source: ConstitutionIndex, isDraft: boolean) => {
    const headings = new Map(source.headings.map((heading) => [heading.index, heading]));
    const name = isDraft ? 'Draft constitution' : 'Constitution';
    return source.passages.flatMap((passage, index): SearchEntry[] => {
      if (source.contents.has(index)) return [];
      const heading = headings.get(index);
      return [{
        id: passage.id,
        title: heading?.title ?? [name, passage.page && `page ${passage.page}`].filter(Boolean).join(', '),
        detail: heading ? [name, heading.soNumber && `S.O ${heading.soNumber}`].filter(Boolean).join(' · ') : undefined,
        keys: heading?.soNumber ? [`S.O ${heading.soNumber}`] : [],
        body: passage.text,
        target: { path: `/standing-orders?${new URLSearchParams({ ...(isDraft ? { doc: 'draft' } : {}), at: passage.id })}` },
      }];
    });
  };
  const passages = [...toEntries(main, false), ...toEntries(draft, true)];

  // The constitution page shows this older table only when no document has been uploaded.
  if (documents.some((document) => document.id === 'standing_orders')) return passages;
  const orders = (await getOfflineStandingOrders()) ?? (await fetchAllRows<StandingOrder>('standing_orders'));
  return [
    ...passages,
    ...orders.map((order) => ({
      id: order.id,
      title: `${order.code} ${order.title}`,
      body: order.content,
      target: { path: `/standing-orders?q=${encodeURIComponent(order.title)}` },
    })),
  ];
};

// Counseling notes stay behind their PIN, so they are never searched here.
const SOURCES = [
  { label: 'Sermons', load: loadSermons },
  { label: 'Sermon notes', load: loadSermonNotes },
  { label: 'Ideas journal', load: loadIdeas },
  { label: 'Meeting minutes', load: loadMeetings },
  { label: 'Diary', load: loadDiary },
  { label: 'Hymns and canticles', load: loadHymns },
  { label: 'Constitution', load: loadConstitution },
];

export const loadSearchGroups = (): Promise<SearchGroup[]> =>
  Promise.all(
    SOURCES.map(async ({ label, load }) => {
      try {
        return { label, entries: (await load()).map(indexEntry), failed: false };
      } catch (error) {
        console.error(`Could not load ${label} for search:`, error);
        return { label, entries: [], failed: true };
      }
    })
  );
