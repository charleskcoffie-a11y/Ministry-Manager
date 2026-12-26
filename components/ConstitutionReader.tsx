import * as React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ZoomIn, ZoomOut } from 'lucide-react';

export interface ConstitutionPassage {
  id: string;
  text: string;
  page?: number;
}

interface ConstitutionReaderProps {
  passages: ConstitutionPassage[];
  title: string;
  fileName?: string;
  selectedPassage: ConstitutionPassage | null;
  renderText: (text: string) => React.ReactNode;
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

const ConstitutionReader = ({ passages, title, fileName, selectedPassage, renderText, onClose }: ConstitutionReaderProps) => {
  const [scale, setScale] = useState(loadScale);
  const scrollRef = useRef<HTMLDivElement>(null);
  const backButtonRef = useRef<HTMLButtonElement>(null);
  const pinchRef = useRef<{ distance: number; startScale: number; scale: number } | null>(null);

  // Search results that mention an SO several times are split into "<id>-so-match-<n>" items.
  const targetId = selectedPassage?.id.split('-so-match-')[0] ?? null;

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
      previousFocus?.focus?.();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container || !targetId) return;

    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(`reader-${targetId}`);
      if (!target) return;
      container.scrollTop += target.getBoundingClientRect().top - container.getBoundingClientRect().top - 16;
    });
    return () => cancelAnimationFrame(frame);
  }, [targetId, passages]);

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

  // The document can run to hundreds of pages, so don't rebuild it on every size change.
  const body = useMemo(
    () =>
      passages.map((item, index) => (
        <div
          key={item.id}
          id={`reader-${item.id}`}
          data-passage
          className={`mb-4 rounded-2xl px-3 py-3 md:px-6 ${targetId === item.id ? 'bg-amber-50 ring-1 ring-amber-300' : ''}`}
        >
          {item.page && (index === 0 || passages[index - 1].page !== item.page) && (
            <div className="mb-5 flex items-center gap-4">
              <div className="h-px flex-1 bg-stone-300" />
              <span className="text-xs font-semibold text-stone-500">Page {item.page}</span>
              <div className="h-px flex-1 bg-stone-300" />
            </div>
          )}
          <p className="whitespace-pre-wrap break-words font-serif text-[calc(1.2rem*var(--reader-scale))] leading-[1.7] text-stone-800">
            {renderText(item.text)}
          </p>
        </div>
      )),
    [passages, targetId, renderText]
  );

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[60] flex flex-col bg-[#fffdf8] pt-[env(safe-area-inset-top)]"
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-stone-200 bg-white px-3 py-2 md:px-6">
        <button
          ref={backButtonRef}
          onClick={onClose}
          className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full border border-stone-200 bg-white px-4 text-sm font-semibold text-stone-700 transition hover:bg-stone-50"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <div className="min-w-0 flex-1 px-1">
          <h2 className="truncate font-serif text-base font-bold text-slate-900 md:text-xl">{title}</h2>
          {fileName && <p className="hidden truncate text-xs text-stone-500 md:block">{fileName}</p>}
        </div>
        <div className="flex shrink-0 items-center">
          <button
            onClick={() => changeScale(scale - SCALE_STEP)}
            disabled={scale <= MIN_SCALE}
            aria-label="Smaller text"
            className="flex h-11 w-11 items-center justify-center rounded-full text-stone-700 transition hover:bg-stone-100 disabled:opacity-30"
          >
            <ZoomOut className="h-5 w-5" />
          </button>
          <span className="hidden w-12 text-center text-sm tabular-nums text-stone-600 sm:inline" aria-live="polite">
            {Math.round(scale * 100)}%
          </span>
          <button
            onClick={() => changeScale(scale + SCALE_STEP)}
            disabled={scale >= MAX_SCALE}
            aria-label="Larger text"
            className="flex h-11 w-11 items-center justify-center rounded-full text-stone-700 transition hover:bg-stone-100 disabled:opacity-30"
          >
            <ZoomIn className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        style={{ '--reader-scale': scale } as React.CSSProperties}
        className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-2 py-4 pb-[calc(2rem+env(safe-area-inset-bottom))] [overflow-anchor:none] md:px-8 md:py-8"
      >
        <div className="mx-auto max-w-5xl">
          {passages.length === 0 ? (
            <p className="mt-10 text-center font-serif text-xl italic text-stone-500">No content loaded.</p>
          ) : (
            body
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ConstitutionReader;
