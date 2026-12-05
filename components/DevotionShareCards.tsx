import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Share2, X } from 'lucide-react';
import type { DevotionalResponse } from '../services/geminiService';
import { createDevotionCards } from '../utils/devotionCards';

const canShareFiles = (files: File[]) => {
  try {
    return !!navigator.share && !!navigator.canShare?.({ files });
  } catch {
    return false;
  }
};

export default function DevotionShareCards({ devotion }: { devotion: DevotionalResponse }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [cards, setCards] = useState<{ file: File; url: string }[]>([]);
  const [index, setIndex] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const urls: string[] = [];
    setFailed(false);
    setCards([]);
    setIndex(0);
    setNotice('');
    createDevotionCards(devotion).then(files => {
      if (!active) return;
      const prepared = files.map(file => {
        const url = URL.createObjectURL(file);
        urls.push(url);
        return { file, url };
      });
      setCards(prepared);
    }).catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      urls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [open, devotion, attempt]);

  const share = async (files: File[]) => {
    setSharing(true);
    setNotice('');
    try {
      // The JPEGs are ready before the tap, so the share sheet opens on the user's gesture.
      await navigator.share({ files });
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') {
        setNotice('Sharing could not open. Save the image and choose it in WhatsApp.');
      }
    } finally {
      setSharing(false);
    }
  };

  const card = cards[index];
  const files = cards.map(item => item.file);
  const singleShare = card && canShareFiles([card.file]);
  const multipleShare = cards.length > 1 && canShareFiles(files);
  return (
    <>
      <button type="button" onClick={() => { dialog.current?.showModal(); setOpen(true); }}
        className="flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white hover:bg-emerald-800">
        <Share2 size={18} /> Share card
      </button>
      <dialog ref={dialog} onClose={() => { setOpen(false); setCards([]); setNotice(''); }}
        aria-label="Share devotion card"
        className="m-auto max-h-[94dvh] w-[min(94vw,30rem)] overflow-y-auto rounded-2xl border-0 bg-white p-5 text-slate-900 shadow-xl backdrop:bg-black/60">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Share devotion card</h2>
          <button type="button" aria-label="Close card preview" onClick={() => dialog.current?.close()}
            className="rounded-full p-2 hover:bg-slate-100"><X size={20} /></button>
        </div>
        {card ? (
          <>
            <div className="rounded-lg bg-stone-100 p-2">
              <img src={card.url} alt={`${devotion.title}, card ${index + 1} of ${cards.length}`}
                className="mx-auto max-h-[45dvh] max-w-full rounded shadow" />
            </div>
            {cards.length > 1 && <div className="my-2 flex items-center justify-center gap-4">
              <button type="button" aria-label="Previous card" disabled={index === 0} onClick={() => setIndex(index - 1)}
                className="rounded p-2 disabled:opacity-30"><ChevronLeft size={20} /></button>
              <span aria-live="polite" className="text-sm">Card {index + 1} of {cards.length}</span>
              <button type="button" aria-label="Next card" disabled={index === cards.length - 1} onClick={() => setIndex(index + 1)}
                className="rounded p-2 disabled:opacity-30"><ChevronRight size={20} /></button>
            </div>}
            <p className="my-3 text-sm text-slate-700">{singleShare
              ? 'Choose WhatsApp, then a chat or My Status. You can also save the image and add it from WhatsApp.'
              : 'Save the image, then open WhatsApp and add it to a chat or My Status.'}</p>
            <div className="flex flex-wrap items-center gap-2">
              {singleShare && <button type="button" disabled={sharing} onClick={() => share([card.file])}
                className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white">Share image</button>}
              {multipleShare && <button type="button" disabled={sharing} onClick={() => share(files)}
                className="rounded-lg border px-4 py-2">Share all {cards.length}</button>}
              <a href={card.url} download={card.file.name}
                className="inline-flex items-center gap-2 rounded-lg border px-4 py-2"><Download size={16} /> Save image</a>
            </div>
          </>
        ) : failed ? (
          <p role="alert">The card could not be created. <button type="button" onClick={() => setAttempt(attempt + 1)}
            className="font-semibold underline">Try again</button></p>
        ) : <p role="status">Preparing your card…</p>}
        {notice && <p role="status" className="mt-3 text-sm text-slate-700">{notice}</p>}
      </dialog>
    </>
  );
}
