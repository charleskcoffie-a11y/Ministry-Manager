import * as React from 'react';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, ChevronRight, Search, Star, X } from 'lucide-react';
import ConstitutionReader, { type ReaderPlace } from './ConstitutionReader';
import {
  loadConstitutionNotes, loadDeviceNotes, saveConstitutionNote,
  type ConstitutionNote, type DocumentVersion, type SaveState,
} from '../services/constitutionNotes';
import {
  buildConstitutionIndex, findHighlights, headingAt, searchConstitution,
  type ConstitutionIndex, type ConstitutionResult, type Heading, type Passage, type TextRange,
} from '../utils/constitutionSearch';

export interface ConstitutionDocument {
  fileName: string;
  content: Passage[];
}

interface ConstitutionBrowserProps {
  main: ConstitutionDocument | null;
  draft: ConstitutionDocument | null;
}

type View = 'all' | 'favourites' | 'notes';

const TITLES: Record<DocumentVersion, string> = { main: 'Constitution', draft: 'Draft constitution' };
const PAGE_SIZE = 50;
const SNIPPET_LENGTH = 220;
const SNIPPET_BEFORE = 70;

const pillClass = (isActive: boolean) =>
  `inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition ${isActive
    ? 'border-slate-900 bg-slate-900 text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-900'
    : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'}`;

const describeHeading = (heading: Heading) => {
  if (heading.soNumber !== null) return `S.O ${heading.soNumber}${heading.fromMain ? ' in the main document' : ''}`;
  return heading.bookNumber !== null ? `No. ${heading.bookNumber}` : '';
};

/** The first words of the text under a heading, for its result. */
const textUnder = (source: ConstitutionIndex, heading: Heading) => {
  // Headings without a number of their own are clauses of this one.
  const next = source.headings.slice(source.headings.indexOf(heading) + 1).find((other) => other.bookNumber !== null);
  let text = '';
  for (let at = heading.index + 1; at < source.passages.length && at < (next?.index ?? Infinity) && text.length < SNIPPET_LENGTH; at += 1) {
    text += `${source.passages[at].text} `;
  }
  return text.length > SNIPPET_LENGTH ? `${text.slice(0, text.lastIndexOf(' ', SNIPPET_LENGTH))} …` : text.trim();
};

const Snippet = ({ text, start, ranges }: { text: string; start: number; ranges: TextRange[] }) => {
  let from = Math.max(0, start - SNIPPET_BEFORE);
  if (from > 0) from = Math.min(start, text.indexOf(' ', from) + 1 || from);
  let to = Math.min(text.length, from + SNIPPET_LENGTH);
  if (to < text.length) to = Math.max(start, text.lastIndexOf(' ', to));

  const parts: React.ReactNode[] = [from > 0 ? '… ' : ''];
  let cursor = from;
  for (const range of ranges) {
    if (range.start < cursor || range.end > to) continue;
    parts.push(text.slice(cursor, range.start), (
      <mark key={range.start} className="rounded bg-amber-200 px-0.5 text-stone-900">{text.slice(range.start, range.end)}</mark>
    ));
    cursor = range.end;
  }
  parts.push(text.slice(cursor, to), to < text.length ? ' …' : '');
  return <>{parts}</>;
};

const describeResult = ({ kind, heading }: ConstitutionResult, soNumber: number | null) => {
  if (kind === 'order') return heading?.fromMain ? `Same heading as S.O ${soNumber} in the main document` : `Standing Order ${soNumber}`;
  if (kind === 'book-number') return heading?.fromMain
    ? `Numbered ${soNumber} in the text of the main document`
    : `Numbered ${soNumber} in the text${heading?.soNumber ? `, listed as S.O ${heading.soNumber}` : ''}`;
  const place = heading ? [describeHeading(heading), heading.title].filter(Boolean).join(', ') : '';
  if (kind === 'mention') return place ? `Mentions S.O ${soNumber}, under ${place}` : `Mentions S.O ${soNumber}`;
  return place;
};

/** Finds the passage a note was written on, even if the document has been replaced since. */
const findNotePassage = (source: ConstitutionIndex, note: ConstitutionNote) => {
  const start = note.excerpt.slice(0, 60);
  const sameId = source.passages.findIndex((passage) => passage.id === note.passage_id);
  if (sameId >= 0 && source.passages[sameId].text.startsWith(start)) return sameId;
  return source.passages.findIndex((passage) => passage.text.startsWith(start));
};

const ConstitutionBrowser = ({ main, draft }: ConstitutionBrowserProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const deferredQuery = useDeferredValue(query);
  const [view, setView] = useState<View>('all');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [notes, setNotes] = useState<ConstitutionNote[]>([]);
  const [saveState, setSaveState] = useState<SaveState | 'failed'>('saved');

  const indexes = useMemo(() => {
    const mainIndex = main ? buildConstitutionIndex(main.content) : null;
    return { main: mainIndex, draft: draft ? buildConstitutionIndex(draft.content, mainIndex ?? undefined) : null };
  }, [main, draft]);

  const wanted: DocumentVersion = params.get('doc') === 'draft' ? 'draft' : 'main';
  const version: DocumentVersion = main ? wanted : 'draft';
  const source = indexes[version];

  useEffect(() => {
    let active = true;
    const load = async () => {
      const onDevice = await loadDeviceNotes();
      if (active) setNotes(onDevice);
      try {
        const loaded = await loadConstitutionNotes();
        if (!active) return;
        setNotes(loaded.notes);
        setSaveState(loaded.state);
      } catch (error) {
        console.error('Could not load constitution notes:', error);
        if (active) setSaveState('failed');
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  // Typing is faster than the address can follow, so each change builds on the last one asked for, and the
  // addresses in between are ignored. Any other change comes from a link or the Back button.
  const latestParams = useRef(params);
  const pendingAddress = useRef<string | null>(null);
  const updateParams = useCallback((change: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(latestParams.current);
    change(next);
    latestParams.current = next;
    pendingAddress.current = next.toString();
    setParams(next, { replace: true });
  }, [setParams]);
  useEffect(() => {
    if (pendingAddress.current !== null && pendingAddress.current !== params.toString()) return;
    pendingAddress.current = null;
    latestParams.current = params;
    setQuery(params.get('q') ?? '');
  }, [location, params]);

  const changeQuery = (value: string) => {
    setQuery(value);
    setLimit(PAGE_SIZE);
    updateParams((next) => (value ? next.set('q', value) : next.delete('q')));
  };

  const changeVersion = (next: DocumentVersion) => {
    setLimit(PAGE_SIZE);
    updateParams((updated) => (next === 'draft' ? updated.set('doc', 'draft') : updated.delete('doc')));
  };

  const isSearching = deferredQuery.trim() !== '';
  const outcomes = useMemo(() => {
    const search = (index: ConstitutionIndex | null) => (index && isSearching ? searchConstitution(index, deferredQuery) : null);
    return { main: search(indexes.main), draft: search(indexes.draft) };
  }, [indexes, deferredQuery, isSearching]);
  const outcome = outcomes[version];
  const highlights = useMemo(
    () => (source ? findHighlights(source, deferredQuery) : new Map<number, TextRange[]>()),
    [source, deferredQuery]
  );

  const placedNotes = useMemo(
    () => notes
      .filter((note) => note.version === version)
      .map((note) => ({ note, index: source ? findNotePassage(source, note) : -1 })),
    [notes, version, source]
  );
  const notesByPassage = useMemo(() => {
    const byPassage = new Map<string, ConstitutionNote>();
    for (const { note, index } of placedNotes) if (source && index >= 0) byPassage.set(source.passages[index].id, note);
    return byPassage;
  }, [placedNotes, source]);

  const notesByPassageRef = useRef(notesByPassage);
  notesByPassageRef.current = notesByPassage;

  const save = useCallback((index: number, change: { is_favorite?: boolean; note?: string }) => {
    if (!source) return;
    const passage = source.passages[index];
    const heading = headingAt(source, index);
    const now = new Date().toISOString();
    const existing = notesByPassageRef.current.get(passage.id);
    const updated: ConstitutionNote = {
      ...(existing ?? {
        id: crypto.randomUUID(),
        version,
        passage_id: passage.id,
        is_favorite: false,
        note: '',
        label: heading ? [describeHeading(heading), heading.title].filter(Boolean).join(', ') : null,
        excerpt: passage.text.slice(0, 300),
        created_at: now,
      }),
      ...change,
      updated_at: now,
    };

    setNotes((current) => {
      const others = current.filter((note) => note.version !== updated.version || note.passage_id !== updated.passage_id);
      return updated.is_favorite || updated.note ? [updated, ...others] : others;
    });
    saveConstitutionNote(updated).then(setSaveState, (error) => {
      console.error('Could not save a constitution note:', error);
      setSaveState('failed');
    });
  }, [source, version]);

  const linkTo = (index: number, offset = 0) => {
    const next = new URLSearchParams();
    if (query) next.set('q', query);
    if (version === 'draft') next.set('doc', 'draft');
    next.set('at', source!.passages[index].id);
    if (offset) next.set('pos', String(offset));
    return { pathname: '/standing-orders', search: `?${next}` };
  };

  const at = params.get('at');
  const position = Number(params.get('pos')) || 0;
  const place = useMemo((): ReaderPlace | null => {
    const index = at && source ? source.passages.findIndex((passage) => passage.id === at) : -1;
    return index >= 0 ? { index, offset: position } : null;
  }, [at, position, source]);

  // Opening a passage adds to the browser's history, so the phone's Back button closes the reader too.
  const openedHere = Boolean((location.state as { fromConstitution?: boolean } | null)?.fromConstitution);
  const closeReader = useCallback(() => {
    if (openedHere) {
      navigate(-1);
      return;
    }
    updateParams((next) => {
      next.delete('at');
      next.delete('pos');
    });
  }, [openedHere, navigate, updateParams]);

  const visibleNotes = placedNotes
    .filter(({ note }) => (view === 'favourites' ? note.is_favorite : note.note !== ''))
    .filter(({ note, index }) => {
      if (!isSearching) return true;
      const text = `${note.label ?? ''}\n${note.note}\n${index >= 0 && source ? source.passages[index].text : note.excerpt}`;
      return searchConstitution(buildConstitutionIndex([{ id: 'note', text }]), deferredQuery).results.length > 0;
    })
    .sort((left, right) => left.index - right.index);

  const favouriteCount = placedNotes.filter(({ note }) => note.is_favorite).length;
  const noteCount = placedNotes.filter(({ note }) => note.note !== '').length;

  const notice = {
    saved: '',
    'device-only': 'Notes and favourites are saved on this device only for now.',
    offline: 'No internet. Notes and favourites are saved on this device and will be sent later.',
    failed: 'Your latest notes could not be saved to your account. They are kept on this device and will be sent when you next open this page.',
  }[saveState];

  const linkState = { fromConstitution: true };
  const cardClass = 'block rounded-2xl border border-stone-200 bg-white px-4 py-4 transition hover:border-amber-400 hover:bg-amber-50/50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-amber-400 dark:hover:bg-slate-700';
  const goTo = (
    <span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-amber-800 dark:text-amber-300">
      Go to this place <ChevronRight className="h-4 w-4" />
    </span>
  );

  const renderResult = (result: ConstitutionResult, order: number) => {
    const { kind, heading, index, start } = result;
    const isHeading = heading !== null && (kind === 'order' || kind === 'book-number');
    return (
      <li key={`${kind}-${index}-${start}-${order}`}>
        <Link to={linkTo(index, start)} state={linkState} className={cardClass}>
          {isHeading && <h2 className="font-serif text-lg font-bold text-slate-900 dark:text-white">{heading.title}</h2>}
          <p className="text-sm font-semibold text-stone-600 dark:text-slate-300">{describeResult(result, outcome!.soNumber)}</p>
          <p className="mt-1 break-words font-serif text-base leading-7 text-stone-800 dark:text-slate-100">
            {isHeading
              ? textUnder(source!, heading)
              : <Snippet text={source!.passages[index].text} start={start} ranges={highlights.get(index) ?? []} />}
          </p>
          {goTo}
        </Link>
      </li>
    );
  };

  const results = outcome?.results ?? [];
  const other: DocumentVersion = version === 'main' ? 'draft' : 'main';
  const otherCount = outcomes[other]?.results.length ?? 0;
  const contents = source?.headings ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-4 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">Constitution and Standing Orders</h1>
        <div role="group" aria-label="Document" className="flex gap-2">
          {(['main', 'draft'] as const).map((name) => (
            <button key={name} onClick={() => changeVersion(name)} aria-pressed={version === name} className={pillClass(version === name)}>
              {name === 'main' ? 'Main' : 'Draft'}
              {outcomes[name] && <span className="font-normal tabular-nums">{outcomes[name]!.results.length}</span>}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-500 dark:text-slate-400" />
        <input
          type="text"
          enterKeyHint="search"
          aria-label="Search the constitution"
          placeholder="S.O 15, a word or a phrase"
          value={query}
          onChange={(event) => changeQuery(event.target.value)}
          className="w-full rounded-xl border border-stone-300 bg-white py-3.5 pl-12 pr-12 text-base text-stone-900 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-amber-500 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400"
        />
        {query && (
          <button
            onClick={() => changeQuery('')}
            aria-label="Clear search"
            className="absolute right-1 top-1/2 -translate-y-1/2 p-3 text-stone-500 hover:text-stone-800 dark:text-slate-400 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={() => setView('all')} aria-pressed={view === 'all'} className={pillClass(view === 'all')}>
          {isSearching ? 'Results' : 'Contents'}
        </button>
        <button onClick={() => setView('favourites')} aria-pressed={view === 'favourites'} className={pillClass(view === 'favourites')}>
          <Star className="h-4 w-4" /> Favourites <span className="font-normal tabular-nums">{favouriteCount}</span>
        </button>
        <button onClick={() => setView('notes')} aria-pressed={view === 'notes'} className={pillClass(view === 'notes')}>
          My notes <span className="font-normal tabular-nums">{noteCount}</span>
        </button>
        {source && source.passages.length > 0 && (
          <Link to={linkTo(0)} state={linkState} className={`${pillClass(false)} sm:ml-auto`}>
            <BookOpen className="h-4 w-4" /> Read full screen
          </Link>
        )}
      </div>

      {notice && (
        <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-100">{notice}</p>
      )}

      {!source && (
        <p className="py-10 text-center text-stone-700 dark:text-slate-200">
          No {version === 'draft' ? 'draft ' : ''}constitution has been uploaded yet. Add one in <Link to="/settings" className="font-semibold underline">Settings</Link>.
        </p>
      )}

      {source && view === 'all' && isSearching && (
        <section aria-live="polite" className="space-y-3">
          <p className="text-sm text-stone-700 dark:text-slate-200">
            {results.length === 0
              ? `Nothing found in the ${version === 'main' ? 'main document' : 'draft'}.`
              : results[0].kind === 'words'
                ? `No exact match. ${results.length === 1 ? 'One place has' : `${results.length} places have`} all of these words close together.`
                : `${results.length} ${results.length === 1 ? 'result' : 'results'} in the ${version === 'main' ? 'main document' : 'draft'}.`}
            {results.some((result) => result.kind === 'book-number' && !result.heading?.fromMain && result.heading?.soNumber) &&
              ' Headings in this document carry two numbers, so both are shown.'}
          </p>
          {results.length === 0 && otherCount > 0 && (
            <button onClick={() => changeVersion(other)} className={pillClass(false)}>
              See {otherCount} in the {other === 'main' ? 'main document' : 'draft'}
            </button>
          )}
          <ul className="space-y-3">{results.slice(0, limit).map(renderResult)}</ul>
          {results.length > limit && (
            <button onClick={() => setLimit(limit + PAGE_SIZE)} className={pillClass(false)}>Show more</button>
          )}
        </section>
      )}

      {source && view === 'all' && !isSearching && (
        contents.length > 0 ? (
          <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-800">
            {contents.map((heading) => (
              <li key={`${heading.index}-${heading.offset}`}>
                <Link
                  to={linkTo(heading.index, heading.offset)}
                  state={linkState}
                  className="flex min-h-12 items-center gap-3 px-4 py-2.5 hover:bg-amber-50 dark:hover:bg-slate-700"
                >
                  <span className="w-16 shrink-0 text-sm font-semibold tabular-nums text-stone-600 dark:text-slate-300">
                    {heading.soNumber !== null ? `S.O ${heading.soNumber}` : `No. ${heading.bookNumber}`}
                  </span>
                  <span className="min-w-0 flex-1 break-words font-serif text-base text-stone-900 dark:text-white">{heading.title}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-stone-500 dark:text-slate-400" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-10 text-center text-stone-700 dark:text-slate-200">
            No numbered headings were found in this document. Search it above, or read it full screen.
          </p>
        )
      )}
      {source && view === 'all' && !isSearching && version === 'draft' && contents.some((heading) => heading.fromMain) && (
        <p className="text-sm text-stone-700 dark:text-slate-200">
          Most headings in the draft have no number, so S.O numbers here come from the same headings in the main document.
        </p>
      )}

      {source && view !== 'all' && (
        visibleNotes.length === 0 ? (
          <p className="py-10 text-center text-stone-700 dark:text-slate-200">
            {isSearching
              ? `None of your ${view === 'notes' ? 'notes' : 'favourites'} match this search.`
              : `No ${view === 'notes' ? 'notes' : 'favourites'} yet. Open a passage and tap it to add one.`}
          </p>
        ) : (
          <ul className="space-y-3">
            {visibleNotes.map(({ note, index }) => {
              const content = (
                <>
                  {note.label && <p className="text-sm font-semibold text-stone-600 dark:text-slate-300">{note.label}</p>}
                  <p className="mt-1 line-clamp-3 break-words font-serif text-base leading-7 text-stone-800 dark:text-slate-100">{note.excerpt}</p>
                  {note.note && (
                    <p className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-amber-100/70 px-4 py-3 text-base text-stone-800 dark:bg-amber-400/10 dark:text-slate-100">{note.note}</p>
                  )}
                </>
              );
              return (
                <li key={`${note.version}-${note.passage_id}`}>
                  {index >= 0 ? (
                    <Link to={linkTo(index)} state={linkState} className={cardClass}>{content}{goTo}</Link>
                  ) : (
                    <div className={cardClass}>
                      {content}
                      <p className="mt-2 text-sm text-stone-700 dark:text-slate-200">This passage is not in the current document.</p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )
      )}

      {source && place && (
        <ConstitutionReader
          key={`${version}-${at}-${position}`}
          document={source}
          title={TITLES[version]}
          fileName={version === 'draft' ? draft?.fileName : main?.fileName}
          place={place}
          highlights={highlights}
          notes={notesByPassage}
          notice={notice}
          onSave={save}
          onClose={closeReader}
        />
      )}
    </div>
  );
};

export default ConstitutionBrowser;
