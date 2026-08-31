import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  BookOpen, Search, X, ChevronRight, ChevronLeft, ArrowLeft,
  Bookmark, List, AlertCircle, Star, ExternalLink,
  PenLine, Highlighter, Plus, Trash2, Save, ChevronUp, Loader2, ZoomIn, ZoomOut
} from 'lucide-react';
import worshipIndex from '../public/book_of_worship_index.json';
import { supabase } from '../supabaseClient';

// ── Constants ────────────────────────────────────────────────────────────────
const BOW_FAVORITES_TABLE   = 'book_of_worship_favorites';
const BOW_NOTES_TABLE       = 'book_of_worship_notes';
const BOW_ANNOTATIONS_TABLE = 'book_of_worship_annotations';

const HIGHLIGHT_COLORS: Record<string, { bg: string; border: string; dot: string; label: string }> = {
  yellow: { bg: 'bg-yellow-100',  border: 'border-yellow-300', dot: 'bg-yellow-400',  label: 'Yellow' },
  green:  { bg: 'bg-green-100',   border: 'border-green-300',  dot: 'bg-green-500',   label: 'Green'  },
  blue:   { bg: 'bg-blue-100',    border: 'border-blue-300',   dot: 'bg-blue-500',    label: 'Blue'   },
  pink:   { bg: 'bg-pink-100',    border: 'border-pink-300',   dot: 'bg-pink-500',    label: 'Pink'   },
  purple: { bg: 'bg-purple-100',  border: 'border-purple-300', dot: 'bg-purple-500',  label: 'Purple' },
};

// ── Types ────────────────────────────────────────────────────────────────────
interface Section {
  id: number;
  title: string;
  category: string;
  page: number;
}

interface Annotation {
  id: string;
  section_id: number;
  color: string;
  text: string;
  page_ref: number | null;
  created_at: string;
}

// ── Static data ──────────────────────────────────────────────────────────────
const ALL_SECTIONS: Section[] = worshipIndex as Section[];
const CATEGORIES = Array.from(new Set(ALL_SECTIONS.map(s => s.category)));
const PDF_URL = `${import.meta.env.BASE_URL}methodist_liturgy.pdf`;
const PRINTED_PAGE_OFFSET = 1;
const toPdfPage = (printedPage: number) => printedPage + PRINTED_PAGE_OFFSET;
const toPrintedPage = (pdfPage: number) => Math.max(0, pdfPage - PRINTED_PAGE_OFFSET);
const pdfPageUrl = (pdfPage: number) => `${PDF_URL}#page=${pdfPage}&zoom=page-width&toolbar=0&navpanes=0&scrollbar=0`;
const printedPageUrl = (printedPage: number) => pdfPageUrl(toPdfPage(printedPage));

let pdfModulePromise: Promise<any> | null = null;
let pdfWorkerUrlPromise: Promise<string> | null = null;

const getPdfModule = async () => {
  if (!pdfModulePromise) {
    pdfModulePromise = import('pdfjs-dist/legacy/build/pdf.js').then((module) => (module as any).default ?? module);
  }

  const pdfjsLib = await pdfModulePromise;

  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    if (!pdfWorkerUrlPromise) {
      pdfWorkerUrlPromise = import('pdfjs-dist/build/pdf.worker.min.js?url').then((module) => module.default);
    }
    pdfjsLib.GlobalWorkerOptions.workerSrc = await pdfWorkerUrlPromise;
  }

  return pdfjsLib;
};

// ── Toast ────────────────────────────────────────────────────────────────────
interface ToastProps { message: string; visible: boolean; isError?: boolean }
const Toast: React.FC<ToastProps> = ({ message, visible, isError }) => (
  <div className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full
    ${isError ? 'bg-red-900 border-red-500/40' : 'bg-slate-800 border-white/20'}
    border text-white text-sm font-medium shadow-xl flex items-center gap-2 transition-all duration-300
    ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'}`}>
    <Star className={`w-3.5 h-3.5 ${isError ? 'text-red-400' : 'text-amber-400 fill-amber-400'}`} />
    {message}
  </div>
);

// ── Main Component ───────────────────────────────────────────────────────────
const BookOfWorship: React.FC = () => {
  // ── Navigation state ──────────────────────────────────────────────────────
  const [query, setQuery]                     = useState('');
  const [activeCategory, setActiveCategory]   = useState<string>('All');
  const [selectedSection, setSelectedSection] = useState<Section | null>(null);
  const [sidebarOpen, setSidebarOpen]         = useState(true);
  const [notesOpen, setNotesOpen]             = useState(false);
  const [isMobile, setIsMobile]               = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 1024;
  });

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 1024);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // ── PDF state ─────────────────────────────────────────────────────────────
  const [pdfError, setPdfError]     = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfDocLoading, setPdfDocLoading] = useState(false);
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [zoom, setZoom] = useState<number>(1.1);
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const lastAutoPageTurnRef = useRef<number>(0);
  const pendingScrollEdgeRef = useRef<'top' | 'bottom' | null>(null);
  const lastViewerScrollTopRef = useRef<number>(0);

  // ── Favourites ────────────────────────────────────────────────────────────
  const [favorites, setFavorites]   = useState<Set<number>>(new Set());
  const [favLoading, setFavLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase.from(BOW_FAVORITES_TABLE).select('section_id');
        if (!cancelled && !error && data)
          setFavorites(new Set(data.map((r: { section_id: number }) => r.section_id)));
      } catch (err) {
        console.error('Failed to load BOW favourites:', err);
      } finally {
        if (!cancelled) setFavLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // ── Notes ─────────────────────────────────────────────────────────────────
  const [noteText, setNoteText]     = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteLoaded, setNoteLoaded] = useState(false);
  const noteSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!selectedSection) return;
    let cancelled = false;
    setNoteLoaded(false);
    setNoteText('');
    (async () => {
      const { data } = await supabase
        .from(BOW_NOTES_TABLE)
        .select('note_text')
        .eq('section_id', selectedSection.id)
        .maybeSingle();
      if (!cancelled) { setNoteText(data?.note_text ?? ''); setNoteLoaded(true); }
    })();
    return () => { cancelled = true; };
  }, [selectedSection?.id]);

  const saveNote = useCallback(async (sectionId: number, text: string) => {
    setNoteSaving(true);
    await supabase.from(BOW_NOTES_TABLE).upsert(
      { section_id: sectionId, note_text: text },
      { onConflict: 'user_id,section_id' }
    );
    setNoteSaving(false);
  }, []);

  const handleNoteChange = (val: string) => {
    setNoteText(val);
    if (!selectedSection) return;
    if (noteSaveTimer.current) clearTimeout(noteSaveTimer.current);
    noteSaveTimer.current = setTimeout(() => saveNote(selectedSection.id, val), 1200);
  };

  // ── Annotations ───────────────────────────────────────────────────────────
  const [annotations, setAnnotations]               = useState<Annotation[]>([]);
  const [annotationsLoading, setAnnotationsLoading] = useState(false);
  const [newAnnotationText, setNewAnnotationText]   = useState('');
  const [newAnnotationColor, setNewAnnotationColor] = useState('yellow');
  const [newAnnotationPage, setNewAnnotationPage]   = useState('');
  const [addingAnnotation, setAddingAnnotation]     = useState(false);

  useEffect(() => {
    if (!selectedSection) return;
    let cancelled = false;
    setAnnotationsLoading(true);
    (async () => {
      const { data } = await supabase
        .from(BOW_ANNOTATIONS_TABLE)
        .select('*')
        .eq('section_id', selectedSection.id)
        .order('created_at', { ascending: false });
      if (!cancelled) { setAnnotations((data as Annotation[]) ?? []); setAnnotationsLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [selectedSection?.id]);

  const addAnnotation = async () => {
    if (!newAnnotationText.trim() || !selectedSection) return;
    const pageRef = newAnnotationPage ? parseInt(newAnnotationPage, 10) : null;
    const { data, error } = await supabase
      .from(BOW_ANNOTATIONS_TABLE)
      .insert({ section_id: selectedSection.id, color: newAnnotationColor, text: newAnnotationText.trim(), page_ref: pageRef })
      .select().single();
    if (!error && data) {
      setAnnotations(prev => [data as Annotation, ...prev]);
      setNewAnnotationText(''); setNewAnnotationPage(''); setAddingAnnotation(false);
    }
  };

  const deleteAnnotation = async (id: string) => {
    setAnnotations(prev => prev.filter(a => a.id !== id));
    await supabase.from(BOW_ANNOTATIONS_TABLE).delete().eq('id', id);
  };

  // ── Toast ─────────────────────────────────────────────────────────────────
  const [toast, setToast] = useState<{ message: string; visible: boolean; isError?: boolean }>({ message: '', visible: false });
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((message: string, isError = false) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ message, visible: true, isError });
    toastTimer.current = setTimeout(() => setToast(t => ({ ...t, visible: false })), 2200);
  }, []);

  // ── Favourite toggle ──────────────────────────────────────────────────────
  const toggleFavorite = useCallback(async (e: React.MouseEvent, section: Section) => {
    e.stopPropagation();
    const isFav = favorites.has(section.id);
    setFavorites(prev => { const n = new Set(prev); isFav ? n.delete(section.id) : n.add(section.id); return n; });
    showToast(isFav ? 'Removed from Favourites' : 'Added to Favourites');
    try {
      if (isFav) await supabase.from(BOW_FAVORITES_TABLE).delete().eq('section_id', section.id);
      else       await supabase.from(BOW_FAVORITES_TABLE).insert({ section_id: section.id });
    } catch {
      setFavorites(prev => { const n = new Set(prev); isFav ? n.add(section.id) : n.delete(section.id); return n; });
      showToast('Error saving favourite', true);
    }
  }, [favorites, showToast]);

  // ── Filtering ─────────────────────────────────────────────────────────────
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => { searchRef.current?.focus(); }, []);

  const filteredSections = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return ALL_SECTIONS.filter(s => {
      const haystack = `${s.title} ${s.category}`.toLowerCase();
      const matchesQuery    = words.length === 0 || words.every(w => haystack.includes(w));
      const matchesCategory = activeCategory === 'All' ? true
        : activeCategory === '★ Favourites' ? favorites.has(s.id)
        : s.category === activeCategory;
      return matchesQuery && matchesCategory;
    });
  }, [query, activeCategory, favorites]);

  const grouped = useMemo(() => {
    const map = new Map<string, Section[]>();
    filteredSections.forEach(s => {
      if (!map.has(s.category)) map.set(s.category, []);
      map.get(s.category)!.push(s);
    });
    return map;
  }, [filteredSections]);

  const openSection = (section: Section) => {
    setSelectedSection(section);
    setPdfError(false);
    setPdfLoading(true);
    setAddingAnnotation(false);
    setCurrentPage(toPdfPage(section.page));
    if (window.innerWidth < 1024) setSidebarOpen(false);
  };

  const handleBack = () => { setSelectedSection(null); setSidebarOpen(true); };
  const readerHeight = isMobile ? '72vh' : '78vh';

  const handleReaderWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    if (!pdfDoc || pdfLoading) return;

    const el = e.currentTarget;
    const now = Date.now();
    if (now - lastAutoPageTurnRef.current < 420) return;

    const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 10;
    const nearTop = el.scrollTop <= 10;

    if (e.deltaY > 0 && nearBottom && currentPage < pdfDoc.numPages) {
      e.preventDefault();
      lastAutoPageTurnRef.current = now;
      pendingScrollEdgeRef.current = 'top';
      setCurrentPage((p) => Math.min(pdfDoc.numPages, p + 1));
      return;
    }

    if (e.deltaY < 0 && nearTop && currentPage > 1) {
      e.preventDefault();
      lastAutoPageTurnRef.current = now;
      pendingScrollEdgeRef.current = 'bottom';
      setCurrentPage((p) => Math.max(1, p - 1));
    }
  }, [pdfDoc, pdfLoading, currentPage]);

  const handleReaderScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    if (!pdfDoc || pdfLoading) return;

    const el = e.currentTarget;
    const now = Date.now();
    const currentTop = el.scrollTop;
    const isScrollingDown = currentTop > lastViewerScrollTopRef.current;
    const isScrollingUp = currentTop < lastViewerScrollTopRef.current;
    lastViewerScrollTopRef.current = currentTop;

    if (now - lastAutoPageTurnRef.current < 420) return;

    const nearBottom = currentTop + el.clientHeight >= el.scrollHeight - 8;
    const nearTop = currentTop <= 8;

    if (isScrollingDown && nearBottom && currentPage < pdfDoc.numPages) {
      lastAutoPageTurnRef.current = now;
      pendingScrollEdgeRef.current = 'top';
      setCurrentPage((p) => Math.min(pdfDoc.numPages, p + 1));
      return;
    }

    if (isScrollingUp && nearTop && currentPage > 1) {
      lastAutoPageTurnRef.current = now;
      pendingScrollEdgeRef.current = 'bottom';
      setCurrentPage((p) => Math.max(1, p - 1));
    }
  }, [pdfDoc, pdfLoading, currentPage]);

  useEffect(() => {
    let cancelled = false;
    setPdfDocLoading(true);
    setPdfError(false);

    (async () => {
      try {
        const pdfjsLib = await getPdfModule();
        const loadingTask = pdfjsLib.getDocument(PDF_URL);
        const doc = await loadingTask.promise;
        if (!cancelled) {
          setPdfDoc(doc);
          setCurrentPage((prev) => Math.min(Math.max(prev, 1), doc.numPages));
        }
      } catch (err) {
        console.error('Failed to load Book of Worship PDF:', err);
        if (!cancelled) setPdfError(true);
      } finally {
        if (!cancelled) setPdfDocLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedSection) return;
    setCurrentPage(toPdfPage(selectedSection.page));
  }, [selectedSection]);

  useEffect(() => {
    if (!selectedSection || !pdfDoc || !canvasEl || !viewerRef.current || pdfError) return;

    let cancelled = false;
    let renderTask: any = null;

    const renderCurrentPage = async () => {
      try {
        setPdfLoading(true);
        const pageNumber = Math.min(Math.max(currentPage, 1), pdfDoc.numPages);
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled || !canvasEl) return;

        const containerWidth = Math.max((viewerRef.current?.clientWidth ?? 0) - 20, 320);
        const unscaledViewport = page.getViewport({ scale: 1 });
        const fitScale = containerWidth / unscaledViewport.width;
        const viewport = page.getViewport({ scale: fitScale * zoom });
        const canvas = canvasEl;
        const context = canvas.getContext('2d');
        if (!context) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        context.clearRect(0, 0, viewport.width, viewport.height);

        renderTask = page.render({
          canvasContext: context,
          viewport,
        });

        await renderTask.promise;

        if (pendingScrollEdgeRef.current && viewerRef.current) {
          viewerRef.current.scrollTop = pendingScrollEdgeRef.current === 'bottom'
            ? viewerRef.current.scrollHeight
            : 0;
          lastViewerScrollTopRef.current = viewerRef.current.scrollTop;
          pendingScrollEdgeRef.current = null;
        }
      } catch (err: any) {
        if (err?.name !== 'RenderingCancelledException') {
          console.error('PDF page render failed:', err);
          if (!cancelled) setPdfError(true);
        }
      } finally {
        if (!cancelled) setPdfLoading(false);
      }
    };

    renderCurrentPage();

    return () => {
      cancelled = true;
      if (renderTask?.cancel) renderTask.cancel();
    };
  }, [selectedSection?.id, pdfDoc, canvasEl, currentPage, zoom, isMobile, sidebarOpen, pdfError]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="h-full min-h-full bg-gradient-to-br from-slate-900 via-[#1e1b4b] to-slate-900 flex flex-col overflow-hidden">

      {/* ── Header ── */}
      <div className="sticky top-0 z-20 flex-shrink-0 border-b border-white/10 px-5 py-3.5 bg-black/20 backdrop-blur-sm">
        <div className="max-w-screen-2xl mx-auto flex items-center gap-4">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/30">
            <BookOpen className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white tracking-wide">Book of Worship</h1>
            <p className="text-xs text-slate-400">Methodist Liturgy — Order of Service</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {selectedSection && (
              <button onClick={() => setNotesOpen(v => !v)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition border
                  ${notesOpen
                    ? 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200'
                    : 'bg-white/8 border-white/12 text-slate-300 hover:bg-white/15 hover:text-white'}`}
              >
                <PenLine className="w-3.5 h-3.5" />
                Notes &amp; Highlights
                {annotations.length > 0 && (
                  <span className="ml-0.5 bg-indigo-500/25 text-indigo-200 rounded-full px-1.5 text-[10px]">
                    {annotations.length}
                  </span>
                )}
              </button>
            )}
            <button onClick={() => setSidebarOpen(v => !v)}
              className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white border border-white/20 rounded-lg px-3 py-1.5 transition">
              <List className="w-4 h-4" />
              {sidebarOpen ? 'Hide' : 'Index'}
            </button>
          </div>
        </div>
      </div>

      {/* ── Body ── */}
      <div className="flex-1 flex overflow-hidden max-w-screen-2xl w-full mx-auto min-h-0 h-full">

        {isMobile && sidebarOpen && (
          <button
            aria-label="Close index"
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px] z-30"
          />
        )}

        {/* ── Left: Section Index ── */}
        <aside className={`${isMobile
          ? `fixed inset-y-0 left-0 z-40 w-[86vw] max-w-sm bg-[#0f1530] border-r border-white/10 flex flex-col min-h-0 transition-transform duration-300 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`
          : `flex-shrink-0 w-72 bg-black/25 border-r border-white/8 flex flex-col min-h-0 h-full transition-all duration-300 overflow-hidden ${sidebarOpen ? 'max-w-xs opacity-100' : 'max-w-0 opacity-0 pointer-events-none'}`}`}>

          <div className="p-4 border-b border-white/8">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input ref={searchRef} type="text" value={query} onChange={e => setQuery(e.target.value)}
                placeholder="Search services…"
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-white/8 border border-white/10 text-white placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/40" />
              {query && <button type="button" aria-label="Clear search" onClick={() => setQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/60 rounded"><X className="w-4 h-4" /></button>}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {['All', '★ Favourites', ...CATEGORIES].map(cat => (
                <button key={cat} onClick={() => setActiveCategory(cat)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium transition
                    ${activeCategory === cat
                      ? cat === '★ Favourites' ? 'bg-amber-400 text-slate-900' : 'bg-amber-500 text-slate-900'
                      : cat === '★ Favourites'
                        ? 'bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 border border-amber-500/25'
                        : 'bg-white/8 text-slate-300 hover:bg-white/15 hover:text-white'}`}>
                  {cat}
                  {cat === '★ Favourites' && (
                    favLoading
                      ? <span className="ml-1 opacity-40">…</span>
                      : favorites.size > 0
                        ? <span className="ml-1 bg-amber-500/25 text-amber-200 rounded-full px-1">{favorites.size}</span>
                        : null
                  )}
                </button>
              ))}
            </div>
            {query && <p className="mt-2 text-xs text-slate-400">{filteredSections.length} result{filteredSections.length !== 1 ? 's' : ''}</p>}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
            {filteredSections.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-40 text-slate-400 text-sm gap-2 px-6 text-center">
                <Search className="w-8 h-8 opacity-30" />
                <p>No sections match "{query}"</p>
              </div>
            ) : (
              Array.from(grouped.entries()).map(([category, sections]) => (
                <div key={category}>
                  <div className="sticky top-0 z-10 px-4 py-2 bg-slate-900/95 border-b border-white/5">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400/70">{category}</span>
                  </div>
                  {sections.map(section => (
                    <div key={section.id} role="button" tabIndex={0} onClick={() => openSection(section)} onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSection(section); }
                    }}
                      className={`w-full flex items-center gap-3 px-4 py-3 text-left transition group
                        ${selectedSection?.id === section.id
                          ? 'bg-amber-500/12 border-l-2 border-amber-400'
                          : 'hover:bg-white/5 border-l-2 border-transparent'} focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-400/70`}>
                      <Bookmark className={`w-4 h-4 flex-shrink-0 transition ${selectedSection?.id === section.id ? 'text-amber-400' : 'text-slate-600 group-hover:text-amber-400/50'}`} />
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-medium leading-snug truncate ${selectedSection?.id === section.id ? 'text-amber-200' : 'text-slate-200 group-hover:text-white'}`}>{section.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">Page {section.page}</p>
                      </div>
                      <button type="button" aria-label={`${favorites.has(section.id) ? 'Remove' : 'Add'} ${section.title} ${favorites.has(section.id) ? 'from' : 'to'} favourites`} onClick={e => toggleFavorite(e, section)}
                        className={`p-1 rounded-full transition flex-shrink-0 hover:scale-110
                          ${favorites.has(section.id) ? 'text-amber-400' : 'text-slate-600 hover:text-amber-400 opacity-0 group-hover:opacity-100 focus-visible:opacity-100'} focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70`}>
                        <Star className={`w-4 h-4 ${favorites.has(section.id) ? 'fill-amber-400' : ''}`} />
                      </button>
                      <ChevronRight className={`w-4 h-4 flex-shrink-0 transition ${selectedSection?.id === section.id ? 'text-amber-400' : 'text-slate-600 group-hover:text-slate-400'}`} />
                    </div>
                  ))}
                </div>
              ))
            )}
          </div>
        </aside>

        {/* ── Centre: Book-style PDF viewer ── */}
        <main className="flex-1 flex flex-col overflow-hidden"
          style={{ background: 'linear-gradient(160deg, #2a2742 0%, #181628 100%)' }}>
          {selectedSection ? (
            <>
              {/* Toolbar */}
              <div className="flex-shrink-0 flex items-center gap-2 px-4 py-2.5 border-b border-white/8 bg-black/20">
                <button onClick={handleBack} className="flex items-center gap-1.5 text-sm text-slate-300 hover:text-white transition lg:hidden">
                  <ArrowLeft className="w-4 h-4" /> Index
                </button>
                <div className="flex-1 min-w-0">
                  <h2 className="text-sm font-semibold text-white truncate">{selectedSection.title}</h2>
                  <p className="text-xs text-slate-400">Page {toPrintedPage(currentPage)}</p>
                </div>
                {pdfDoc && (
                  <div className="hidden md:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/5 border border-white/10">
                    <button
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage <= 1}
                      className="p-1 rounded text-slate-300 hover:text-white disabled:opacity-40"
                      aria-label="Previous page"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-xs text-slate-300 min-w-20 text-center">{toPrintedPage(currentPage)} / {pdfDoc.numPages - PRINTED_PAGE_OFFSET}</span>
                    <button
                      onClick={() => setCurrentPage((p) => Math.min(pdfDoc.numPages, p + 1))}
                      disabled={currentPage >= pdfDoc.numPages}
                      className="p-1 rounded text-slate-300 hover:text-white disabled:opacity-40"
                      aria-label="Next page"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
                <div className="hidden md:flex items-center gap-1 rounded-lg bg-white/5 border border-white/10 px-1.5 py-1">
                  <button
                    onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.1).toFixed(1))))}
                    className="p-1 rounded text-slate-300 hover:text-white"
                    aria-label="Zoom out"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="text-[11px] text-slate-300 min-w-10 text-center">{Math.round(zoom * 100)}%</span>
                  <button
                    onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.1).toFixed(1))))}
                    className="p-1 rounded text-slate-300 hover:text-white"
                    aria-label="Zoom in"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                </div>
                <button onClick={e => toggleFavorite(e, selectedSection)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition border
                    ${favorites.has(selectedSection.id)
                      ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                      : 'bg-white/8 border-white/10 text-slate-300 hover:bg-amber-500/12 hover:text-amber-300'}`}>
                  <Star className={`w-3.5 h-3.5 ${favorites.has(selectedSection.id) ? 'fill-amber-400 text-amber-400' : ''}`} />
                  {favorites.has(selectedSection.id) ? 'Saved' : 'Favourite'}
                </button>
                <a href={printedPageUrl(selectedSection.page)} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/8 border border-white/10 text-slate-300 hover:bg-white/15 hover:text-white transition">
                  <ExternalLink className="w-3.5 h-3.5" /> New Tab
                </a>
              </div>

              {/* Book page */}
              <div className="flex-1 overflow-hidden p-4 md:p-8 flex justify-center items-start">
                <div className="relative w-full max-w-3xl" style={{ minHeight: readerHeight }}>
                  {/* Spine */}
                  <div className="absolute inset-y-0 left-0 w-5 z-10 pointer-events-none rounded-l-sm"
                    style={{ background: 'linear-gradient(to right, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0.05) 100%)' }} />
                  {/* Right binding glow */}
                  <div className="absolute inset-y-0 right-0 w-2 z-10 pointer-events-none"
                    style={{ background: 'linear-gradient(to left, rgba(0,0,0,0.2), transparent)' }} />

                  {/* Page surface */}
                  <div className="overflow-hidden rounded-sm"
                    style={{
                      minHeight: readerHeight,
                      background: '#faf9f5',
                      boxShadow: '-6px 0 12px rgba(0,0,0,0.5), 6px 0 24px rgba(0,0,0,0.35), 0 8px 40px rgba(0,0,0,0.5)',
                    }}>

                    {/* Page top edge rule */}
                    <div className="h-1 w-full" style={{ background: 'linear-gradient(to right, #c8a96e33, #c8a96e88, #c8a96e33)' }} />

                    {pdfError ? (
                      <div className="flex flex-col items-center justify-center min-h-96 gap-4 px-8 text-center"
                        style={{ background: '#faf6ee' }}>
                        <AlertCircle className="w-12 h-12 text-amber-500/50" />
                        <p className="text-slate-600 font-medium">Reader failed to render this page</p>
                        <a href={pdfPageUrl(currentPage)} target="_blank" rel="noopener noreferrer"
                          className="flex items-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-white font-semibold rounded-lg text-sm transition shadow">
                          <ExternalLink className="w-4 h-4" /> Open in new tab
                        </a>
                      </div>
                    ) : (
                        <div
                          ref={viewerRef}
                          onWheel={handleReaderWheel}
                          onScroll={handleReaderScroll}
                          className="w-full h-full overflow-y-scroll overflow-x-auto flex justify-center items-start scrollbar-thin scrollbar-thumb-slate-400/60 scrollbar-track-transparent"
                          style={{ minHeight: readerHeight, height: readerHeight }}
                        >
                        <canvas ref={setCanvasEl} className="block max-w-none h-auto" />
                      </div>
                    )}

                    {/* Loading overlay */}
                    {(pdfLoading || pdfDocLoading) && !pdfError && (
                      <div className="absolute inset-0 flex items-center justify-center rounded-sm"
                        style={{ background: 'rgba(250,249,245,0.9)', backdropFilter: 'blur(4px)' }}>
                        <div className="flex flex-col items-center gap-3 text-slate-400">
                          <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
                          <p className="text-sm font-medium text-slate-500">Opening page…</p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Page number footer */}
                  <div className="flex justify-center mt-3">
                      <span className="px-4 py-1 rounded-full bg-black/30 border border-white/10 text-xs text-slate-400 shadow">
                      Page {toPrintedPage(currentPage)}
                    </span>
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* Welcome */
            <div className="flex flex-col items-center justify-center h-full gap-6 px-8 text-center">
              <div className="relative">
                <div className="w-28 h-28 rounded-2xl bg-amber-500/10 border border-amber-400/20 flex items-center justify-center shadow-xl shadow-amber-900/20">
                  <BookOpen className="w-14 h-14 text-amber-300/60" />
                </div>
                <div className="absolute -right-2 -bottom-2 w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/20 flex items-center justify-center shadow">
                  <PenLine className="w-4 h-4 text-indigo-300/70" />
                </div>
              </div>
              <div>
                <h2 className="text-2xl font-bold text-white mb-2">Methodist Liturgy</h2>
                <p className="text-slate-400 text-sm max-w-sm leading-relaxed">
                  Select a service from the index to read it here. Star sections as favourites, write notes, and add colour-coded highlights.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 mt-1">
                {ALL_SECTIONS.slice(0, 6).map(s => (
                  <button key={s.id} onClick={() => openSection(s)}
                    className="px-3 py-1.5 rounded-full text-xs bg-white/8 hover:bg-amber-500/15 text-slate-300 hover:text-amber-200 border border-white/10 hover:border-amber-400/25 transition">
                    {s.title}
                  </button>
                ))}
              </div>
            </div>
          )}
        </main>

        {/* ── Right: Notes & Highlights panel ── */}
        {selectedSection && notesOpen && isMobile && (
          <button
            aria-label="Close notes"
            onClick={() => setNotesOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px] z-40"
          />
        )}

        {selectedSection && notesOpen && (
          <aside className={`${isMobile
            ? 'fixed inset-y-0 right-0 z-50 w-[88vw] max-w-sm border-l border-white/10 flex flex-col overflow-hidden'
            : 'flex-shrink-0 w-80 border-l border-white/8 flex flex-col overflow-hidden'}`}
            style={{ background: '#0e0c1e' }}>

            <div className="flex items-center justify-between px-4 py-3 border-b border-white/8">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <PenLine className="w-4 h-4 text-indigo-400" />
                Notes &amp; Highlights
              </div>
              <button onClick={() => setNotesOpen(false)} className="text-slate-400 hover:text-white transition p-1 rounded-lg hover:bg-white/8">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">

              {/* Notes */}
              <div className="p-4 border-b border-white/8">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Section Notes</span>
                  {noteSaving
                    ? <span className="flex items-center gap-1 text-xs text-slate-500"><Loader2 className="w-3 h-3 animate-spin" />Saving…</span>
                    : noteLoaded && noteText
                      ? <span className="text-xs text-green-400/60 flex items-center gap-1"><Save className="w-3 h-3" />Saved</span>
                      : null}
                </div>
                {!noteLoaded
                  ? <div className="flex items-center justify-center h-20 text-slate-500 text-xs gap-1"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading…</div>
                  : <textarea value={noteText} onChange={e => handleNoteChange(e.target.value)}
                      placeholder="Write your notes for this section…" rows={5}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-slate-200 placeholder-slate-500 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500/40 leading-relaxed"
                    />}
              </div>

              {/* Highlights */}
              <div className="p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Highlighter className="w-3.5 h-3.5 text-yellow-400" />
                    Highlights
                    {annotations.length > 0 && <span className="bg-white/10 text-slate-300 rounded-full px-1.5 text-[10px]">{annotations.length}</span>}
                  </span>
                  <button onClick={() => setAddingAnnotation(v => !v)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 text-xs font-medium border border-indigo-500/20 transition">
                    {addingAnnotation ? <><ChevronUp className="w-3.5 h-3.5" />Cancel</> : <><Plus className="w-3.5 h-3.5" />Add</>}
                  </button>
                </div>

                {addingAnnotation && (
                  <div className="rounded-xl border border-white/10 bg-white/3 p-3 flex flex-col gap-2.5">
                    <textarea value={newAnnotationText} onChange={e => setNewAnnotationText(e.target.value)}
                      placeholder="What did you highlight or want to remember?" rows={3}
                      className="w-full bg-white/8 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-500 resize-none focus:outline-none focus:ring-2 focus:ring-yellow-500/30"
                    />
                    <div className="flex items-center gap-2">
                      <input type="number" value={newAnnotationPage} onChange={e => setNewAnnotationPage(e.target.value)}
                        placeholder="Page #" min={1}
                        className="w-20 bg-white/8 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-yellow-500/30" />
                      <div className="flex items-center gap-1.5 flex-1 justify-center">
                        {Object.entries(HIGHLIGHT_COLORS).map(([key, c]) => (
                          <button key={key} onClick={() => setNewAnnotationColor(key)} title={c.label}
                            className={`w-5 h-5 rounded-full ${c.dot} transition ring-offset-1 ring-offset-slate-900 ${newAnnotationColor === key ? 'ring-2 ring-white/60 scale-110' : 'hover:scale-110'}`} />
                        ))}
                      </div>
                      <button onClick={addAnnotation} disabled={!newAnnotationText.trim()}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-900 text-xs font-bold transition">
                        Save
                      </button>
                    </div>
                  </div>
                )}

                {annotationsLoading
                  ? <div className="flex items-center justify-center h-12 text-slate-500 text-xs gap-1"><Loader2 className="w-3.5 h-3.5 animate-spin" />Loading…</div>
                  : annotations.length === 0
                    ? <p className="text-xs text-slate-500 text-center py-6 leading-relaxed">No highlights yet.<br />Click <span className="text-indigo-300">Add</span> to create one.</p>
                    : <div className="flex flex-col gap-2">
                        {annotations.map(a => {
                          const c = HIGHLIGHT_COLORS[a.color] ?? HIGHLIGHT_COLORS.yellow;
                          return (
                            <div key={a.id} className={`rounded-xl border ${c.border} ${c.bg} p-3 relative group`}>
                              {a.page_ref && <span className="text-[10px] font-bold text-slate-500 mb-1 block">Page {a.page_ref}</span>}
                              <p className="text-sm text-slate-700 leading-relaxed">{a.text}</p>
                              <button onClick={() => deleteAnnotation(a.id)}
                                className="absolute top-2 right-2 p-1 rounded-full text-slate-400 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                }
              </div>
            </div>
          </aside>
        )}
      </div>

      {isMobile && selectedSection && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-slate-900/90 backdrop-blur-md border border-white/15 rounded-2xl px-2 py-1.5 flex items-center gap-1.5 shadow-2xl">
          <button
            onClick={() => setSidebarOpen(true)}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-200 bg-white/10"
          >
            Index
          </button>
          {pdfDoc && (
            <>
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-200 bg-white/10"
              >
                Prev
              </button>
              <button
                onClick={() => setCurrentPage((p) => Math.min(pdfDoc.numPages, p + 1))}
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-200 bg-white/10"
              >
                Next
              </button>
            </>
          )}
          <button
            onClick={() => setNotesOpen(v => !v)}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-200 bg-white/10"
          >
            Notes
          </button>
          <a
            href={pdfPageUrl(currentPage)}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-900 bg-amber-400"
          >
            Open
          </a>
        </div>
      )}

      <Toast message={toast.message} visible={toast.visible} isError={toast.isError} />
    </div>
  );
};

export default BookOfWorship;
