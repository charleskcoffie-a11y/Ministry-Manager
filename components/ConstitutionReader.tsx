import * as React from 'react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Lightbulb, Loader2, NotebookPen, Star, ZoomIn, ZoomOut } from 'lucide-react';
import type { ConstitutionNote } from '../services/constitutionNotes';
import { explainStandingOrder } from '../services/geminiService';
import { headingAt, type ConstitutionIndex, type Heading, type TextRange } from '../utils/constitutionSearch';

export interface ReaderPlace {
  index: number;
  offset: number;
}

interface ConstitutionReaderProps {
  document: ConstitutionIndex;
  title: string;
  fileName?: string;
  place: ReaderPlace | null;
  highlights: Map<number, TextRange[]>;
  notes: Map<string, ConstitutionNote>;
  notice?: string;
  onSave: (index: number, change: { is_favorite?: boolean; note?: string }) => void;
  onClose: () => void;
}

const TEXT_SCALE_KEY = 'constitution_reader_text_scale_v1';
const MIN_SCALE = 0.8;
const MAX_SCALE = 2.4;
const SCALE_STEP = 0.2;

const clampScale = (value: number) =>
  Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number(value.toFixed(2))));

const loadScale = () => {
  try {
    const stored = Number(window.localStorage.getItem(TEXT_SCALE_KEY));
    return stored ? clampScale(stored) : 1;
  } catch {
    return 1;
  }
};

const touchDistance = (touches: React.TouchList) =>
  Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);

const actionClass =
  'inline-flex min-h-11 items-center gap-2 rounded-full border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700';

/** Text with the search matches marked, and an anchor at the place a link points to. */
const MarkedText = ({ text, ranges, anchor }: { text: string; ranges: TextRange[]; anchor?: number }) => {
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  const addText = (until: number) => {
    if (anchor !== undefined && anchor >= cursor && anchor < until) {
      parts.push(text.slice(cursor, anchor), <span key="anchor" data-anchor />);
      cursor = anchor;
    }
    parts.push(text.slice(cursor, until));
    cursor = until;
  };

  for (const { start, end } of ranges) {
    if (start < cursor) continue;
    addText(start);
    const hasAnchor = anchor !== undefined && anchor >= start && anchor < end;
    parts.push(
      <mark key={start} {...(hasAnchor ? { 'data-anchor': true } : {})} className="rounded bg-amber-200 px-0.5 text-stone-900">
        {text.slice(start, end)}
      </mark>
    );
    cursor = end;
  }
  addText(text.length);
  return <>{parts}</>;
};

const NoteEditor = ({ note, onSave, onDone }: { note: string; onSave: (text: string) => void; onDone: () => void }) => {
  const [text, setText] = useState(note);
  const pendingRef = useRef<string | null>(null);
  const saveRef = useRef(onSave);
  saveRef.current = onSave;
  pendingRef.current = text.trim() === note ? null : text.trim();

  // Leaving the page keeps what was typed; only Cancel discards it.
  useEffect(() => () => {
    if (pendingRef.current !== null) saveRef.current(pendingRef.current);
  }, []);

  return (
    <div className="mt-3">
      <textarea
        autoFocus
        aria-label="Your note"
        placeholder="Write your note here"
        rows={4}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-base text-stone-800 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
      />
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          onClick={onDone}
          className="inline-flex min-h-11 items-center rounded-full bg-slate-900 px-5 text-sm font-semibold text-white transition hover:bg-slate-700 dark:bg-amber-500 dark:text-slate-900 dark:hover:bg-amber-400"
        >
          Save note
        </button>
        <button
          onClick={() => {
            pendingRef.current = null;
            onDone();
          }}
          className={actionClass}
        >
          Cancel
        </button>
      </div>
    </div>
  );
};

const Explanation = ({ heading, text }: { heading: Heading | null; text: string }) => {
  const [answer, setAnswer] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    explainStandingOrder(heading ? heading.title : 'Constitution passage', text).then((result) => {
      if (active) setAnswer(result || 'Could not generate an explanation right now.');
    });
    return () => {
      active = false;
    };
  }, [heading, text]);

  return (
    <div className="mt-3 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-900" aria-live="polite">
      {answer === null ? (
        <p className="flex items-center gap-2 text-sm text-stone-600 dark:text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin" /> Explaining this passage
        </p>
      ) : (
        <>
          <p className="whitespace-pre-wrap text-base text-stone-800 dark:text-slate-100">{answer}</p>
          <p className="mt-2 text-sm text-stone-600 dark:text-slate-400">Written by AI. Check it against the text above.</p>
        </>
      )}
    </div>
  );
};

interface PassageProps {
  document: ConstitutionIndex;
  index: number;
  ranges: TextRange[] | undefined;
  note: ConstitutionNote | undefined;
  isOpen: boolean;
  isTarget: boolean;
  anchor: number | undefined;
  onToggle: (index: number) => void;
  onJump: (heading: Heading) => void;
  onSave: ConstitutionReaderProps['onSave'];
}

const NO_RANGES: TextRange[] = [];

const PassageBlock = React.memo(({ document: source, index, ranges, note, isOpen, isTarget, anchor, onToggle, onJump, onSave }: PassageProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [isExplaining, setIsExplaining] = useState(false);
  const passage = source.passages[index];
  const listed = source.contents.get(index);
  const isHeading = passage.text.length <= 140 && source.headings.some((heading) => heading.index === index);
  const textClass = 'whitespace-pre-wrap break-words font-serif text-[calc(1.2rem*var(--reader-scale))] leading-[1.7]';

  if (listed) {
    return (
      <div data-passage id={`reader-${index}`} className="px-3 md:px-6">
        <button
          onClick={() => onJump(listed)}
          className={`${textClass} w-full py-1.5 text-left text-amber-900 underline decoration-amber-400 underline-offset-4 hover:decoration-amber-700 dark:text-amber-200`}
        >
          {passage.text}
        </button>
      </div>
    );
  }

  const toggle = () => {
    // Dragging to select words to copy is not a tap.
    if (window.getSelection()?.isCollapsed ?? true) onToggle(index);
  };

  return (
    <div
      data-passage
      id={`reader-${index}`}
      className={`rounded-2xl px-3 py-2 md:px-6 ${isTarget ? 'bg-amber-50 ring-1 ring-amber-300 dark:bg-amber-400/10 dark:ring-amber-400/50' : isOpen ? 'bg-stone-100 dark:bg-slate-800' : ''}`}
    >
      {passage.page && (index === 0 || source.passages[index - 1].page !== passage.page) && (
        <div className="mb-4 flex items-center gap-4">
          <div className="h-px flex-1 bg-stone-300 dark:bg-slate-600" />
          <span className="text-sm font-semibold text-stone-600 dark:text-slate-300">Page {passage.page}</span>
          <div className="h-px flex-1 bg-stone-300 dark:bg-slate-600" />
        </div>
      )}
      <div className="flex items-start gap-2">
        <p onClick={toggle} className={`${textClass} min-w-0 flex-1 cursor-pointer text-stone-800 dark:text-slate-100 ${isHeading ? 'pt-4 font-bold' : ''}`}>
          <MarkedText text={passage.text} ranges={ranges ?? NO_RANGES} anchor={anchor} />
        </p>
        <button
          onClick={() => onToggle(index)}
          aria-expanded={isOpen}
          aria-label={note?.is_favorite ? 'Favourite. Options for this passage' : 'Options for this passage'}
          className={`-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl leading-none hover:bg-stone-200 dark:hover:bg-slate-700 ${isHeading ? 'mt-3' : ''} ${note?.is_favorite ? 'text-amber-600 dark:text-amber-400' : 'text-stone-500 dark:text-slate-400'}`}
        >
          {note?.is_favorite ? '★' : '⋯'}
        </button>
      </div>

      {note?.note && !isEditing && (
        <div className="mt-2 rounded-xl border border-amber-300 bg-amber-100/70 px-4 py-3 dark:border-amber-400/40 dark:bg-amber-400/10">
          <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">Your note</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-base text-stone-800 dark:text-slate-100">{note.note}</p>
        </div>
      )}

      {isOpen && !isEditing && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={() => onSave(index, { is_favorite: !note?.is_favorite })} aria-pressed={Boolean(note?.is_favorite)} className={actionClass}>
            <Star className={`h-4 w-4 ${note?.is_favorite ? 'fill-amber-500 text-amber-600' : ''}`} />
            {note?.is_favorite ? 'Remove favourite' : 'Add to favourites'}
          </button>
          <button onClick={() => setIsEditing(true)} className={actionClass}>
            <NotebookPen className="h-4 w-4" /> {note?.note ? 'Edit note' : 'Add note'}
          </button>
          {note?.note && (
            <button
              onClick={() => {
                if (window.confirm('Delete this note?')) onSave(index, { note: '' });
              }}
              className={actionClass}
            >
              Delete note
            </button>
          )}
          <button onClick={() => setIsExplaining(true)} disabled={isExplaining} className={actionClass}>
            <Lightbulb className="h-4 w-4" /> Explain
          </button>
        </div>
      )}
      {isEditing && (
        <NoteEditor note={note?.note ?? ''} onSave={(text) => onSave(index, { note: text })} onDone={() => setIsEditing(false)} />
      )}
      {isOpen && isExplaining && <Explanation heading={headingAt(source, index)} text={passage.text} />}
    </div>
  );
});

const ConstitutionReader: React.FC<ConstitutionReaderProps> = ({ document: source, title, fileName, place, highlights, notes, notice, onSave, onClose }) => {
  const [scale, setScale] = useState(loadScale);
  const [target, setTarget] = useState(place);
  const [openIndex, setOpenIndex] = useState<number | null>(place?.index ?? null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const backButtonRef = useRef<HTMLButtonElement>(null);
  const pinchRef = useRef<{ distance: number; startScale: number; scale: number } | null>(null);

  // Resizing reflows the text, so keep the reader at the passage that was at the top of the screen.
  const applyScale = useCallback((next: number) => {
    const container = scrollRef.current;
    if (!container) return;

    const containerTop = container.getBoundingClientRect().top;
    const anchor = (Array.from(container.querySelectorAll('[data-passage]')) as HTMLElement[])
      .find((el) => el.getBoundingClientRect().bottom > containerTop);
    const before = anchor?.getBoundingClientRect();
    const progress = before ? (containerTop - before.top) / before.height : 0;

    container.style.setProperty('--reader-scale', String(next));

    if (anchor) {
      const after = anchor.getBoundingClientRect();
      container.scrollTop += after.top + progress * after.height - containerTop;
    }
  }, []);

  const changeScale = (next: number) => {
    const clamped = clampScale(next);
    applyScale(clamped);
    setScale(clamped);
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(TEXT_SCALE_KEY, String(scale));
    } catch {
      // Storage can be unavailable in private browsing; the size still applies for this visit.
    }
  }, [scale]);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    // The reader is portalled outside #root, so this keeps Tab from reaching the page it covers.
    const appRoot = document.getElementById('root');
    appRoot?.setAttribute('inert', '');
    backButtonRef.current?.focus();
    return () => {
      appRoot?.removeAttribute('inert');
      previousFocus?.focus?.({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !(event.target instanceof HTMLTextAreaElement)) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useLayoutEffect(() => {
    const container = scrollRef.current;
    if (!container || !target) return;

    const passage = document.getElementById(`reader-${target.index}`);
    if (!passage) return;
    // In a long passage, go to the words themselves and leave a little of the text above them.
    const anchor = passage.querySelector('[data-anchor]');
    const passageTop = passage.getBoundingClientRect().top;
    const anchorTop = anchor?.getBoundingClientRect().top ?? passageTop;
    const isFarDown = anchorTop - passageTop > container.clientHeight / 2;
    container.scrollTop += (isFarDown ? anchorTop - 96 : passageTop - 16) - container.getBoundingClientRect().top;
  }, [target]);

  const jump = useCallback((heading: Heading) => {
    setTarget({ index: heading.index, offset: heading.offset });
    setOpenIndex(heading.index);
  }, []);
  const toggle = useCallback((index: number) => setOpenIndex((open) => (open === index ? null : index)), []);

  const handleTouchStart = (event: React.TouchEvent) => {
    if (event.touches.length !== 2) return;
    pinchRef.current = { distance: touchDistance(event.touches), startScale: scale, scale };
  };

  const handleTouchMove = (event: React.TouchEvent) => {
    const pinch = pinchRef.current;
    if (!pinch || event.touches.length !== 2) return;
    const next = clampScale(pinch.startScale * (touchDistance(event.touches) / pinch.distance));
    if (next === pinch.scale) return;
    pinch.scale = next;
    applyScale(next);
  };

  const handleTouchEnd = () => {
    if (!pinchRef.current) return;
    setScale(pinchRef.current.scale);
    pinchRef.current = null;
  };

  // The document has thousands of passages, so don't rebuild the list on every size change.
  const body = useMemo(
    () =>
      source.passages.map((passage, index) => (
        <PassageBlock
          key={passage.id}
          document={source}
          index={index}
          ranges={highlights.get(index)}
          note={notes.get(passage.id)}
          isOpen={openIndex === index}
          isTarget={target?.index === index}
          anchor={target?.index === index ? target.offset : undefined}
          onToggle={toggle}
          onJump={jump}
          onSave={onSave}
        />
      )),
    [source, highlights, notes, openIndex, target, toggle, jump, onSave]
  );

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[60] flex flex-col bg-[#fffdf8] pt-[env(safe-area-inset-top)] dark:bg-slate-900"
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-stone-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 md:px-6">
        <button ref={backButtonRef} onClick={onClose} className={`${actionClass} shrink-0`}>
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <div className="min-w-0 flex-1 px-1">
          <h2 className="truncate font-serif text-base font-bold text-slate-900 dark:text-white md:text-xl">{title}</h2>
          {fileName && <p className="hidden truncate text-sm text-stone-600 dark:text-slate-300 md:block">{fileName}</p>}
        </div>
        <div className="flex shrink-0 items-center text-stone-700 dark:text-slate-100">
          <button
            onClick={() => changeScale(scale - SCALE_STEP)}
            disabled={scale <= MIN_SCALE}
            aria-label="Smaller text"
            className="flex h-11 w-11 items-center justify-center rounded-full transition hover:bg-stone-100 disabled:opacity-30 dark:hover:bg-slate-700"
          >
            <ZoomOut className="h-5 w-5" />
          </button>
          <span className="hidden w-12 text-center text-sm tabular-nums sm:inline" aria-live="polite">
            {Math.round(scale * 100)}%
          </span>
          <button
            onClick={() => changeScale(scale + SCALE_STEP)}
            disabled={scale >= MAX_SCALE}
            aria-label="Larger text"
            className="flex h-11 w-11 items-center justify-center rounded-full transition hover:bg-stone-100 disabled:opacity-30 dark:hover:bg-slate-700"
          >
            <ZoomIn className="h-5 w-5" />
          </button>
        </div>
      </div>
      <p className="shrink-0 border-b border-stone-200 bg-stone-50 px-4 py-2 text-sm text-stone-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 md:px-8" aria-live="polite">
        {notice || 'Tap any passage to add a note or a favourite.'}
      </p>

      <div
        ref={scrollRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        style={{ '--reader-scale': scale } as React.CSSProperties}
        className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-2 py-4 pb-[calc(2rem+env(safe-area-inset-bottom))] [overflow-anchor:none] md:px-8 md:py-8"
      >
        <div className="mx-auto max-w-4xl space-y-1">{body}</div>
      </div>
    </div>,
    document.body
  );
};

export default ConstitutionReader;
