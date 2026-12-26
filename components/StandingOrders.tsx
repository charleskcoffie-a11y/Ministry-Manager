
import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import * as React from 'react';
import { supabase } from '../supabaseClient';
import { getOfflineDocument, getOfflineStandingOrders } from '../services/offlineLibrary';
import { shouldUseSavedCopy } from '../utils/connection';
import { StandingOrder } from '../types';
import { 
  Search, BookOpen, ChevronRight, ChevronLeft, Bot, FileText, X, ArrowLeft, 
  AlignJustify, Scale, Bookmark, Gavel, ScrollText, CheckCircle2, 
  Library, PanelLeftClose
} from 'lucide-react';
import { explainStandingOrder } from '../services/geminiService';
import { useLocation, useNavigate } from 'react-router-dom';

interface DocContent {
  id: string;
  text: string;
  page?: number;
}

interface DocBookmark {
  id: string;
  text: string;
  page?: number;
  note: string;
  soLabel: string | null;
  createdAt: string;
  version?: 'main' | 'draft';
}

const DOC_BOOKMARKS_KEY = 'standing_orders_doc_bookmarks_v1';
const DOC_BOOKMARKS_DOC_ID = 'standing_orders_bookmarks';

const normalizeDocBookmarks = (value: unknown): DocBookmark[] => {
  if (!Array.isArray(value)) return [];

  const seen = new Set<string>();
  const normalized: DocBookmark[] = [];

  for (const raw of value as Array<Record<string, unknown>>) {
    const id = String(raw.id ?? '').trim();
    const text = String(raw.text ?? '').trim();
    if (!id || !text) continue;

    const version = raw.version === 'draft' ? 'draft' : 'main';
    const bookmarkKey = `${version}:${id}`;
    if (seen.has(bookmarkKey)) continue;
    seen.add(bookmarkKey);

    normalized.push({
      id,
      text,
      page: typeof raw.page === 'number' ? raw.page : undefined,
      note: String(raw.note ?? '').trim(),
      soLabel: typeof raw.soLabel === 'string' && raw.soLabel.trim() ? raw.soLabel.trim() : null,
      createdAt: typeof raw.createdAt === 'string' && raw.createdAt.trim() ? raw.createdAt : new Date().toISOString(),
      version,
    });
  }

  return normalized;
};

const getDocBookmarkKey = (id: string, version: 'main' | 'draft' = 'main') => `${version}:${id}`;

const matchesDocVersion = (bookmark: DocBookmark, version: 'main' | 'draft') => {
  if (bookmark.version) return bookmark.version === version;
  return version === 'main';
};

const mergeDocBookmarks = (localItems: DocBookmark[], remoteItems: DocBookmark[]) => {
  const merged = new Map<string, DocBookmark>();

  for (const item of [...remoteItems, ...localItems]) {
    const key = getDocBookmarkKey(item.id, item.version ?? 'main');
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, item);
      continue;
    }

    const existingTime = Date.parse(existing.createdAt);
    const nextTime = Date.parse(item.createdAt);
    const nextIsNewer = Number.isFinite(nextTime) && (!Number.isFinite(existingTime) || nextTime >= existingTime);

    if (nextIsNewer) {
      merged.set(key, item);
    }
  }

  return Array.from(merged.values());
};

const StandingOrders = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(location.search);
  const initialQuery = searchParams.get('q') || '';

  const [orders, setOrders] = useState<StandingOrder[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);

  const [docMode, setDocMode] = useState(false);
  const [docVersion, setDocVersion] = useState<'main' | 'draft'>('main');
  const [docContent, setDocContent] = useState<DocContent[]>([]);
  const [docFileName, setDocFileName] = useState<string>('');
  const [mainDocContent, setMainDocContent] = useState<DocContent[]>([]);
  const [mainDocFileName, setMainDocFileName] = useState<string>('');
  const [draftDocContent, setDraftDocContent] = useState<DocContent[]>([]);
  const [draftDocFileName, setDraftDocFileName] = useState<string>('');

  const [parsing, setParsing] = useState(false);
  const [showFullDoc, setShowFullDoc] = useState(false);
  const [navCollapsed, setNavCollapsed] = useState(false);

  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedOrder, setSelectedOrder] = useState<StandingOrder | null>(null);
  const [selectedDocItem, setSelectedDocItem] = useState<DocContent | null>(null);
  
  const [aiExplanation, setAiExplanation] = useState<string>('');
  const [aiLoading, setAiLoading] = useState(false);
  const [docBookmarks, setDocBookmarks] = useState<DocBookmark[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const stored = window.localStorage.getItem(DOC_BOOKMARKS_KEY);
      if (!stored) return [];
      return normalizeDocBookmarks(JSON.parse(stored));
    } catch {
      return [];
    }
  });
  const [showDocBookmarksOnly, setShowDocBookmarksOnly] = useState(false);
  const [bookmarkNoteDraft, setBookmarkNoteDraft] = useState('');
  const [bookmarksReadyForSync, setBookmarksReadyForSync] = useState(false);

  // Initialize ref explicitly
  const fullDocViewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const newSearch = searchQuery ? `q=${encodeURIComponent(searchQuery)}` : '';
    navigate({ search: newSearch }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  // A passage opened from the search page, shown once its document has loaded.
  const passageToOpenRef = React.useRef<{ id: string; version: 'main' | 'draft' } | null>(
    (location.state as { openPassage?: { id: string; version: 'main' | 'draft' } } | null)?.openPassage ?? null
  );

  const reloadDraftContent = useCallback(async () => {
    try {
      const { data, error: draftMetaError } = shouldUseSavedCopy()
        ? { data: await getOfflineDocument('standing_orders_draft'), error: null }
        : await supabase
          .from('uploaded_documents')
          .select('*', { count: 'exact', head: false })
          .eq('id', 'standing_orders_draft')
          .single();
      let draftMeta = data;

      if (draftMetaError && draftMetaError.code !== 'PGRST116') {
        console.error('Error fetching draft constitution:', draftMetaError);
        draftMeta = await getOfflineDocument('standing_orders_draft');
      }

      if (draftMeta?.content && Array.isArray(draftMeta.content) && draftMeta.content.length > 0) {
        const normalizedDraft = (draftMeta.content as DocContent[]).map(item => ({
          ...item,
          id: item.id.startsWith('draft-') ? item.id : `draft-${item.id}`,
        }));
        setDraftDocFileName(draftMeta.filename || 'Draft Constitution');
        setDraftDocContent(normalizedDraft);
        console.log('Draft content loaded:', normalizedDraft.length, 'items');
      }
    } catch (err) {
      console.error('Error reloading draft:', err);
    }
  }, []);

  useEffect(() => {
    const fetchSavedDocument = async () => {
      let savedBookmarksChecked = false;
      try {
        setParsing(true);
        const { data: onlineDocument, error } = shouldUseSavedCopy()
          ? { data: await getOfflineDocument('standing_orders'), error: null }
          : await supabase
            .from('uploaded_documents')
            .select('*')
            .eq('id', 'standing_orders')
            .single();

        if (error && error.code !== 'PGRST116') {
           console.error("Error fetching saved document:", error);
        }

        const data = error && error.code !== 'PGRST116'
          ? await getOfflineDocument('standing_orders')
          : onlineDocument;

        if (data && data.content) {
          console.log("Restored document:", data.filename);
          setMainDocFileName(data.filename);
          setMainDocContent(data.content);
          setDocFileName(data.filename);
          setDocContent(data.content);
          setDocMode(true);
        }

        // Load persisted draft constitution (parsed content)
        await reloadDraftContent();

        if (shouldUseSavedCopy()) return;

        const { data: bookmarkData, error: bookmarkError } = await supabase
          .from('uploaded_documents')
          .select('content')
          .eq('id', DOC_BOOKMARKS_DOC_ID)
          .single();

        if (bookmarkError && bookmarkError.code !== 'PGRST116') {
          console.error('Error fetching saved bookmarks:', bookmarkError);
        } else {
          savedBookmarksChecked = true;
        }

        if (bookmarkData?.content) {
          const remoteBookmarks = normalizeDocBookmarks(bookmarkData.content);
          setDocBookmarks(prev => mergeDocBookmarks(prev, remoteBookmarks));
        }
      } catch (err) {
        console.error("Unexpected error loading document:", err);
      } finally {
        setParsing(false);
        setLoading(false);
        // Syncing before the saved bookmarks were read would overwrite them with this device's list.
        setBookmarksReadyForSync(savedBookmarksChecked);
      }
    };

    fetchSavedDocument();
  }, [reloadDraftContent]);

  // Reload draft content when switching to draft view in case it was updated in Settings
  useEffect(() => {
    if (docVersion === 'draft' && draftDocContent.length === 0) {
      reloadDraftContent();
    }
  }, [docVersion, draftDocContent.length, reloadDraftContent]);

  // Keep the active document source synchronized after async loads from Settings uploads.
  useEffect(() => {
    if (!docMode) return;

    if (docVersion === 'draft') {
      setDocContent(draftDocContent);
      setDocFileName(draftDocFileName || 'Draft Constitution');
      return;
    }

    setDocContent(mainDocContent);
    setDocFileName(mainDocFileName);
  }, [docMode, docVersion, draftDocContent, draftDocFileName, mainDocContent, mainDocFileName]);

  useEffect(() => {
    const passage = passageToOpenRef.current;
    if (!passage) return;

    const content = passage.version === 'draft' ? draftDocContent : mainDocContent;
    const item = content.find((entry) => entry.id === passage.id);
    if (!item) return;

    passageToOpenRef.current = null;
    setDocMode(true);
    setDocVersion(passage.version);
    setSelectedDocItem(item);
  }, [mainDocContent, draftDocContent]);

  const normalizeSoNumber = (value: string) => String(Number(value));

  const extractSoNumber = (input: string) => {
    // Accept exact SO queries like "SO 60", "S.O.60", "Standing Order 60", or "60".
    const match = input.trim().match(/^(?:(?:standing\s*order|s\.?\s*o\.?)\s*)?(\d+)$/i);
    return match ? normalizeSoNumber(match[1]) : null;
  };

  const extractSoNumberLoose = (input: string) => {
    // Accept mixed queries that still include an SO reference, e.g. "draft SO 60 appointments".
    const match = input.match(/\b(?:standing\s*order|s\.?\s*o\.?)\s*(\d+)\b/i);
    return match ? normalizeSoNumber(match[1]) : null;
  };

  const extractSingleNumberToken = (input: string) => {
    // Accept plain numeric searches like "45" or mixed phrases like "draft 45" when there is exactly one number token.
    const matches = input.match(/\d+/g);
    if (!matches || matches.length !== 1) return null;
    return normalizeSoNumber(matches[0]);
  };

  const getQuerySoNumber = (input: string) =>
    extractSoNumber(input) || extractSoNumberLoose(input) || extractSingleNumberToken(input);

  const extractSoLabel = (input: string) => {
    const looseMatch = input.match(/\b(?:standing\s*order|s\.?\s*o\.?)\s*(\d+)\b/i);
    return looseMatch ? `SO ${normalizeSoNumber(looseMatch[1])}` : null;
  };

  const getSoSearchPatterns = (soNumber: string) => {
    const normalized = normalizeSoNumber(soNumber);
    return [
      `\\bS\\.?\\s*O\\.?\\s*0*${normalized}\\b`,
      `\\bStanding\\s*Order\\s*0*${normalized}\\b`,
      `(?:^|[\\s(\\[])0*${normalized}(?=\\s*(?:[).,:;-]|$))`,
      `\\b0*${normalized}\\b`,
    ];
  };

  const findSoMatchIndex = (text: string, soNumber: string): number => {
    const normalized = normalizeSoNumber(soNumber);

    for (const pattern of getSoSearchPatterns(normalized)) {
      const regex = new RegExp(pattern, 'i');
      const match = regex.exec(text);
      if (!match || match.index === undefined) continue;

      const numberOffset = match[0].search(/\d+/);
      return match.index + Math.max(numberOffset, 0);
    }

    return -1;
  };

  const getDocResultLabel = (text: string) => {
    const soNumber = getQuerySoNumber(searchQuery);
    if (soNumber) {
      return `SO ${soNumber}`;
    }

    return extractSoLabel(text);
  };

  const getDocExcerptText = (text: string) => {
    if (!searchQuery.trim()) return text;

    const soNumber = getQuerySoNumber(searchQuery);
    const matchIndex = soNumber
      ? findSoMatchIndex(text, soNumber)
      : text.toLowerCase().indexOf(searchQuery.toLowerCase());

    if (matchIndex < 0) return text;

    const snippetRadius = 220;
    const start = Math.max(0, matchIndex - snippetRadius);
    const end = Math.min(text.length, matchIndex + snippetRadius);
    const prefix = start > 0 ? '... ' : '';
    const suffix = end < text.length ? ' ...' : '';

    return `${prefix}${text.slice(start, end).trim()}${suffix}`;
  };

  const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const getHighlightedFullDocText = (text: string) => {
    const soNumber = getQuerySoNumber(searchQuery.trim());
    if (!soNumber) return text;

    const safeNumber = escapeRegExp(soNumber);
    const highlightRegex = new RegExp(
      `(\\bS\\.?\\s*O\\.?\\s*0*${safeNumber}\\b|\\bStanding\\s*Order\\s*0*${safeNumber}\\b|\\b0*${safeNumber}\\b)`,
      'gi'
    );

    const parts = text.split(highlightRegex);
    if (parts.length <= 1) return text;

    const isHighlightPart = (value: string) =>
      new RegExp(
        `^(?:\\bS\\.?\\s*O\\.?\\s*0*${safeNumber}\\b|\\bStanding\\s*Order\\s*0*${safeNumber}\\b|\\b0*${safeNumber}\\b)$`,
        'i'
      ).test(value);

    return parts.map((part, index) => {
      if (!part) return null;
      if (isHighlightPart(part)) {
        return (
          <mark
            key={`so-highlight-${index}`}
            className="rounded bg-amber-200 px-1 font-semibold text-amber-900"
          >
            {part}
          </mark>
        );
      }

      return <React.Fragment key={`so-part-${index}`}>{part}</React.Fragment>;
    });
  };

  const soMatchesInText = (text: string, soNumber: string): boolean => {
    return findSoMatchIndex(text, soNumber) >= 0;
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(DOC_BOOKMARKS_KEY, JSON.stringify(docBookmarks));
  }, [docBookmarks]);

  useEffect(() => {
    if (!bookmarksReadyForSync) return;

    const syncBookmarks = async () => {
      const { error } = await supabase
        .from('uploaded_documents')
        .upsert(
          {
            id: DOC_BOOKMARKS_DOC_ID,
            filename: 'standing_orders_bookmarks.json',
            content: docBookmarks,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );

      if (error) {
        console.error('Error syncing constitution bookmarks:', error);
      }
    };

    syncBookmarks();
  }, [docBookmarks, bookmarksReadyForSync]);

  const docBookmarkMap = React.useMemo(() => {
    const map = new Map<string, DocBookmark>();
    docBookmarks.forEach(bookmark => {
      map.set(getDocBookmarkKey(bookmark.id, bookmark.version ?? 'main'), bookmark);
    });
    return map;
  }, [docBookmarks]);

  const selectedDocBookmark = React.useMemo(() => {
    if (!selectedDocItem) return null;
    return docBookmarkMap.get(getDocBookmarkKey(selectedDocItem.id, docVersion))
      || docBookmarkMap.get(getDocBookmarkKey(selectedDocItem.id, 'main'))
      || null;
  }, [selectedDocItem, docBookmarkMap, docVersion]);

  useEffect(() => {
    if (!selectedDocItem) {
      setBookmarkNoteDraft('');
      return;
    }
    setBookmarkNoteDraft(selectedDocBookmark?.note || '');
  }, [selectedDocItem, selectedDocBookmark]);

  const upsertDocBookmark = (item: DocContent, noteText: string) => {
    const normalizedNote = noteText.trim();
    const version = docVersion;
    setDocBookmarks(prev => {
      const existingKey = getDocBookmarkKey(item.id, version);
      const existing = prev.find(bookmark => getDocBookmarkKey(bookmark.id, bookmark.version ?? 'main') === existingKey);
      if (existing) {
        return prev.map(bookmark =>
          getDocBookmarkKey(bookmark.id, bookmark.version ?? 'main') === existingKey
            ? {
                ...bookmark,
                text: item.text,
                page: item.page,
                note: normalizedNote,
                soLabel: extractSoLabel(item.text),
                version,
              }
            : bookmark
        );
      }

      return [
        {
          id: item.id,
          text: item.text,
          page: item.page,
          note: normalizedNote,
          soLabel: extractSoLabel(item.text),
          createdAt: new Date().toISOString(),
          version,
        },
        ...prev,
      ];
    });
  };

  const removeDocBookmark = (id: string) => {
    const key = getDocBookmarkKey(id, docVersion);
    setDocBookmarks(prev => prev.filter(bookmark => getDocBookmarkKey(bookmark.id, bookmark.version ?? 'main') !== key));
  };

  const toggleDocBookmark = (item: DocContent) => {
    const key = getDocBookmarkKey(item.id, docVersion);
    if (docBookmarkMap.has(key)) {
      removeDocBookmark(item.id);
      return;
    }

    upsertDocBookmark(item, item.id === selectedDocItem?.id ? bookmarkNoteDraft : '');
  };

  const fetchOrders = useCallback(async () => {
    if (docMode) return;

    setLoading(true);
    let query = supabase.from('standing_orders').select('*');

    const codeNumber = extractSoNumber(searchQuery);

    if (codeNumber) {
      query = query.ilike('code', `%${codeNumber}%`); 
    } else if (searchQuery.trim().length > 0) {
      query = query.or(`title.ilike.%${searchQuery}%,content.ilike.%${searchQuery}%`);
    }

    if (showFavoritesOnly) {
      query = query.eq('is_favorite', true);
    }

    const { data, error } = shouldUseSavedCopy()
      ? { data: null, error: null }
      : await query.order('code', { ascending: true });
    
    if (!error && data) {
      setOrders(data);
    } else {
      const savedOrders = await getOfflineStandingOrders();
      const text = searchQuery.trim().toLowerCase();
      setOrders((savedOrders ?? []).filter((order) => {
        if (showFavoritesOnly && !order.is_favorite) return false;
        if (codeNumber) return order.code.includes(codeNumber);
        return order.title.toLowerCase().includes(text) || order.content.toLowerCase().includes(text);
      }));
    }
    setLoading(false);
  }, [searchQuery, docMode, showFavoritesOnly]);

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      fetchOrders();
    }, 500); 
    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery, fetchOrders, showFavoritesOnly]);

  const toggleFavorite = async (e: React.MouseEvent, order: StandingOrder) => {
    e.stopPropagation();
    
    const newStatus = !order.is_favorite;
    
    setOrders(prev => prev.map(o => o.id === order.id ? { ...o, is_favorite: newStatus } : o));
    if (selectedOrder?.id === order.id) {
      setSelectedOrder({ ...selectedOrder, is_favorite: newStatus });
    }

    try {
      await supabase.from('standing_orders').update({ is_favorite: newStatus }).eq('id', order.id);
    } catch (err) {
      console.error("Error updating favorite", err);
      fetchOrders(); 
    }
  };

  const handleAskAI = async (text: string, code: string = 'Reference') => {
    setAiExplanation('');
    setAiLoading(true);
    const result = await explainStandingOrder(code, text);
    setAiExplanation(result || 'Could not generate explanation right now.');
    setAiLoading(false);
  }

  const splitDocItemsByMultipleMatches = (items: DocContent[], soNumber: string | null): DocContent[] => {
    if (!soNumber) return items;

    const split: DocContent[] = [];

    for (const item of items) {
      if (!soMatchesInText(item.text, soNumber)) {
        split.push(item);
        continue;
      }

      // Find all occurrences of this SO number in the text
      const patterns = getSoSearchPatterns(soNumber);
      const matches: { index: number; length: number }[] = [];

      for (const pattern of patterns) {
        const regex = new RegExp(pattern, 'g');
        let match;
        while ((match = regex.exec(item.text)) !== null) {
          matches.push({ index: match.index, length: match[0].length });
        }
      }

      // Remove duplicates (same index)
      const uniqueMatches = Array.from(
        new Map(matches.map(m => [m.index, m])).values()
      ).sort((a, b) => a.index - b.index);

      if (uniqueMatches.length <= 1) {
        // Single or no match, keep as-is
        split.push(item);
      } else {
        // Multiple matches: create separate items for each occurrence
        for (let i = 0; i < uniqueMatches.length; i++) {
          split.push({
            id: `${item.id}-so-match-${i}`,
            text: item.text,
            page: item.page,
          });
        }
      }
    }

    return split;
  };

  const filteredDocContent = useMemo(() => {
    const trimmedQuery = searchQuery.trim();
    if (!trimmedQuery) return docContent;

    const soNumber = getQuerySoNumber(trimmedQuery);

    let filtered = docContent.filter(item => {
      if (soNumber) {
        // Numeric SO queries should only match explicit SO references, not page/paragraph numbers.
        return soMatchesInText(item.text, soNumber);
      }

      return item.text.toLowerCase().includes(trimmedQuery.toLowerCase());
    });

    // If searching by SO number and results have multiple matches in one item, split them
    if (soNumber) {
      filtered = splitDocItemsByMultipleMatches(filtered, soNumber);
    }

    return filtered;
  }, [searchQuery, docContent]);

  const filteredBookmarkedContent = docBookmarks
    .filter(item => {
      const currentVersion = docVersion;
      if (!matchesDocVersion(item, currentVersion)) return false;

      const trimmedQuery = searchQuery.trim();
      if (!trimmedQuery) return true;

      const soNumber = getQuerySoNumber(trimmedQuery);
      if (soNumber) {
        // Numeric SO queries should only match explicit SO references, not page/paragraph numbers.
        return soMatchesInText(item.text, soNumber) || soMatchesInText(item.note || '', soNumber);
      }

      return item.text.toLowerCase().includes(trimmedQuery.toLowerCase()) || (item.note || '').toLowerCase().includes(trimmedQuery.toLowerCase());
    })
    .map(({ id, text, page }) => ({ id, text, page }));

  const visibleDocContent = showDocBookmarksOnly ? filteredBookmarkedContent : filteredDocContent;

  const indexedPageCount = useMemo(() => {
    const pages = new Set<number>();
    docContent.forEach(item => {
      if (typeof item.page === 'number') pages.add(item.page);
    });
    return pages.size;
  }, [docContent]);

  const hasSelection = Boolean(selectedOrder || selectedDocItem);
  const currentDocBookmarkCount = docBookmarks.filter(item => matchesDocVersion(item, docVersion)).length;
  const listHeading = docMode
    ? showDocBookmarksOnly
      ? `${docVersion === 'draft' ? 'Draft ' : ''}Bookmarked Passages`
      : `${docVersion === 'draft' ? 'Draft ' : ''}Constitution Index`
    : showFavoritesOnly
      ? 'Saved Sections'
      : 'Standing Order Library';
  const listSummaryLabel = docMode
    ? showDocBookmarksOnly
      ? `${visibleDocContent.length} bookmarked passage${visibleDocContent.length === 1 ? '' : 's'}`
      : `${visibleDocContent.length} passage${visibleDocContent.length === 1 ? '' : 's'} in view`
    : showFavoritesOnly
      ? `${orders.length} saved sections`
      : `${orders.length} sections in view`;
  const selectedDocSummaryLabel = selectedDocItem
    ? selectedDocBookmark?.soLabel || getDocResultLabel(selectedDocItem.text) || (selectedDocItem.page ? `Page ${selectedDocItem.page}` : 'Document Excerpt')
    : 'Document Excerpt';
  const selectedDocExcerptText = selectedDocItem ? getDocExcerptText(selectedDocItem.text) : '';
  const isSelectedDocBookmarked = selectedDocItem ? docBookmarkMap.has(selectedDocItem.id) : false;

  useEffect(() => {
    if (!showFullDoc || !docMode || !selectedDocItem) return;

    const container = fullDocViewRef.current;
    if (!container) return;

    const scrollToSelected = () => {
      // For split multi-match items, scroll to the base item ID
      const baseId = selectedDocItem.id.includes('-so-match-')
        ? selectedDocItem.id.split('-so-match-')[0]
        : selectedDocItem.id;

      const target = document.getElementById(baseId);
      if (!target) {
        console.warn('Scroll target not found:', baseId);
        return;
      }

      // Use requestAnimationFrame to ensure layout is complete
      requestAnimationFrame(() => {
        const containerRect = container.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const scrollOffset = targetRect.top - containerRect.top - 112;
        container.scrollTop += scrollOffset;

        // Add highlight style
        target.style.backgroundColor = 'rgb(254, 252, 231)'; // amber-50
        target.style.boxShadow = '0 0 0 1px rgb(251, 191, 36)'; // ring-amber-300
      });
    };

    // Delay slightly to ensure DOM is ready
    const timer = window.setTimeout(scrollToSelected, 100);
    return () => window.clearTimeout(timer);
  }, [showFullDoc, docMode, selectedDocItem, docContent]);

  if (showFullDoc && docMode) {
    return (
      <div className="relative min-h-[70vh] overflow-hidden rounded-[2rem] border border-stone-200/80 bg-[radial-gradient(circle_at_top_right,_rgba(217,119,6,0.12),_transparent_24%),linear-gradient(135deg,_#f8fafc_0%,_#fffbeb_45%,_#ffffff_100%)] shadow-[0_35px_100px_rgba(15,23,42,0.14)] animate-fade-in md:h-[calc(100vh-100px)]">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -top-10 right-8 h-48 w-48 rounded-full bg-amber-200/30 blur-3xl" />
          <div className="absolute bottom-0 left-0 h-64 w-64 rounded-full bg-slate-200/40 blur-3xl" />
        </div>

        <div className="relative flex h-full flex-col">
          <div className="border-b border-stone-200/80 bg-white/80 px-5 py-5 backdrop-blur-xl md:px-8">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:gap-5">
                <button
                  onClick={() => setShowFullDoc(false)}
                  className="inline-flex items-center gap-2 self-start rounded-full border border-stone-200 bg-white px-4 py-2 text-sm font-semibold text-stone-600 shadow-sm transition hover:border-stone-300 hover:bg-stone-50"
                >
                  <ArrowLeft className="w-4 h-4" /> Back to Search
                </button>
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.26em] text-amber-700">
                    <span className="rounded-full bg-amber-100 px-3 py-1 text-[11px] text-amber-800">Full Constitution</span>
                    {selectedDocItem?.page && (
                      <span className="rounded-full border border-stone-200 bg-white px-3 py-1 text-[11px] text-stone-600">Page {selectedDocItem.page}</span>
                    )}
                  </div>
                  <h2 className="mt-3 text-3xl font-serif font-bold text-slate-900 md:text-4xl">Full Context Reader</h2>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600 md:text-base">
                    Read the constitution in a calmer paper-style layout. The selected search result is highlighted automatically so you can keep context while reading.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:flex">
                <div className="rounded-2xl border border-stone-200 bg-white/90 px-4 py-3 shadow-sm">
                  <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-stone-400">Passages</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">{docContent.length}</p>
                </div>
                <div className="rounded-2xl border border-stone-200 bg-white/90 px-4 py-3 shadow-sm">
                  <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-stone-400">Pages</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">{indexedPageCount || 'N/A'}</p>
                </div>
                <div className="rounded-2xl border border-stone-200 bg-white/90 px-4 py-3 shadow-sm col-span-2 sm:col-span-1">
                  <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-stone-400">Jump Target</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{selectedDocItem ? selectedDocSummaryLabel : 'Manual reading'}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-5 md:px-8 md:py-8" ref={fullDocViewRef}>
            <div className="mx-auto max-w-5xl rounded-[2rem] border border-stone-200/80 bg-white/75 p-3 shadow-[0_25px_80px_rgba(15,23,42,0.10)] backdrop-blur">
              <div className="rounded-[30px] border border-stone-200 bg-[linear-gradient(180deg,_#fffdf8_0%,_#ffffff_100%)] px-6 py-8 md:px-12 md:py-12">
                <div className="mb-10 border-b border-stone-200 pb-6">
                  <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-stone-400">Constitution Reading Copy</p>
                  <h3 className="mt-3 text-2xl font-serif font-bold text-slate-900 md:text-3xl">Full Text Reference</h3>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600">
                    This view is meant for extended reading. Search results remain highlighted so you can scan surrounding clauses without losing your place.
                  </p>
                </div>

                {docContent.length === 0 && (
                  <p className="mt-10 text-center font-serif text-xl italic text-stone-400">No content loaded.</p>
                )}

                {docContent.map((item, index) => (
                  <div
                    key={item.id}
                    id={item.id}
                    className={`scroll-mt-28 mb-7 rounded-[24px] px-5 py-5 transition-all duration-500 md:px-7 ${selectedDocItem?.id === item.id ? 'bg-amber-50/80 ring-1 ring-amber-200 shadow-sm' : ''}`}
                  >
                    {item.page && index > 0 && docContent[index - 1].page !== item.page && (
                      <div className="my-8 flex items-center gap-4 opacity-70">
                        <div className="h-px flex-1 bg-stone-300" />
                        <span className="rounded-full border border-stone-200 bg-white px-3 py-1 text-[11px] font-bold uppercase tracking-[0.24em] text-stone-500">Page {item.page}</span>
                        <div className="h-px flex-1 bg-stone-300" />
                      </div>
                    )}
                    <p className="whitespace-pre-wrap font-serif text-[1.2rem] leading-[2rem] tracking-[0.01em] text-stone-700 md:text-[1.25rem] md:leading-[2.2rem]">{getHighlightedFullDocText(item.text)}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-[calc(100vh-100px)] overflow-visible rounded-[1.5rem] border border-stone-200/80 bg-[radial-gradient(circle_at_top_right,_rgba(251,191,36,0.08),_transparent_20%),linear-gradient(135deg,_#f8fafc_0%,_#f8f5f1_36%,_#ffffff_100%)] p-2.5 shadow-[0_24px_70px_rgba(15,23,42,0.08)] md:overflow-hidden md:rounded-[2rem] md:p-3">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-16 right-8 h-56 w-56 rounded-full bg-amber-200/30 blur-3xl" />
        <div className="absolute bottom-0 left-0 h-72 w-72 rounded-full bg-slate-200/30 blur-3xl" />
      </div>

      <div className="relative flex h-full flex-col gap-4">
        <div className="overflow-hidden rounded-[22px] border border-slate-900/10 bg-[linear-gradient(135deg,_#1f2937_0%,_#111827_55%,_#4b2e2a_100%)] p-3.5 text-white shadow-[0_24px_60px_rgba(15,23,42,0.28)] md:rounded-[28px] md:p-4">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/10 p-2 backdrop-blur-sm">
              <Gavel className="w-5 h-5 text-amber-400" />
            </div>
            <div className="hidden rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.22em] text-slate-200 backdrop-blur-sm md:inline-flex">
              Constitution Workspace
            </div>
            <h1 className="truncate text-lg font-serif font-bold tracking-tight text-white md:text-2xl">
              Standing Orders & Constitution
            </h1>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-2 md:flex-row md:gap-4">
          <div className={`shrink-0 flex flex-col overflow-hidden rounded-[20px] border border-stone-200/80 bg-white/80 shadow-[0_14px_40px_rgba(15,23,42,0.06)] backdrop-blur-xl transition-all duration-300 ${navCollapsed ? 'w-12 md:w-14' : `w-full md:w-[380px] lg:w-[420px] xl:w-[460px] ${hasSelection ? 'hidden md:flex' : 'flex'}`}`}>
            {navCollapsed ? (
              <div className="flex h-full flex-col items-center justify-between py-3 gap-3">
                <button
                  onClick={() => setNavCollapsed(false)}
                  className="p-2 rounded-full bg-stone-100 hover:bg-amber-50 hover:text-amber-700 text-stone-500 transition"
                  title="Expand navigation"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <div className="flex-1 flex items-center justify-center">
                  <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-stone-300 [writing-mode:vertical-rl]">
                    {listHeading}
                  </span>
                </div>
                <div className="h-8" />
              </div>
            ) : (
            <>
            <div className="border-b border-stone-200/80 bg-white/85 p-3 backdrop-blur-xl">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.28em] text-stone-400">Navigator</p>
                  <h2 className="mt-1 text-lg font-serif font-bold text-slate-900">{listHeading}</h2>
                </div>
                <div className="flex items-center gap-1.5">
                  {docMode && (
                    <div className="flex overflow-hidden rounded-full border border-stone-200 bg-stone-100 p-0.5">
                      <button
                        onClick={() => {
                          setDocVersion('main');
                          setDocContent(mainDocContent);
                          setDocFileName(mainDocFileName);
                          setSelectedDocItem(null);
                        }}
                        className={`rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.16em] transition ${
                          docVersion === 'main' ? 'bg-white text-slate-900 shadow-sm' : 'text-stone-500 hover:text-stone-700'
                        }`}
                      >
                        Main
                      </button>
                      <button
                        onClick={() => {
                          setDocVersion('draft');
                          setDocContent(draftDocContent);
                          setDocFileName(draftDocFileName || 'Draft Constitution');
                          setSelectedDocItem(null);
                        }}
                        title={draftDocContent.length > 0 ? draftDocFileName : 'Upload draft in Settings'}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.16em] transition ${
                          docVersion === 'draft' ? 'bg-amber-500 text-white shadow-sm' : 'text-stone-500 hover:text-stone-700'
                        }`}
                      >
                        Draft {draftDocContent.length === 0 && <FileText className="w-3 h-3 opacity-60" />}
                      </button>
                    </div>
                  )}
                  {docMode ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.2em] text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" /> {docVersion === 'draft' ? (draftDocContent.length > 0 ? 'Draft Saved' : 'No Draft Saved') : 'Synced'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.2em] text-stone-600">
                      <Scale className="w-3.5 h-3.5" /> Library
                    </span>
                  )}
                  <button
                    onClick={() => setNavCollapsed(true)}
                    className="p-1.5 rounded-full hover:bg-stone-100 text-stone-400 transition"
                    title="Collapse navigation"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="relative mt-3">
                <Search className="absolute left-4 top-3.5 h-4 w-4 text-stone-400" />
                <input
                  type="text"
                  placeholder="Search section, rule, passage, or SO number..."
                  className="w-full rounded-2xl border border-stone-200 bg-white pl-10 pr-4 py-3 text-sm font-medium text-stone-700 shadow-sm outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-200 placeholder:text-stone-400"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {!docMode && (
                  <button
                    onClick={() => setShowFavoritesOnly(!showFavoritesOnly)}
                    className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-[0.18em] transition ${showFavoritesOnly ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:bg-stone-50'}`}
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${showFavoritesOnly ? 'fill-amber-600' : ''}`} /> Favorites
                  </button>
                )}
                {docMode && (
                  <button
                    onClick={() => setShowDocBookmarksOnly(!showDocBookmarksOnly)}
                    className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-[0.18em] transition ${showDocBookmarksOnly ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:bg-stone-50'}`}
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${showDocBookmarksOnly ? 'fill-amber-600' : ''}`} /> Bookmarks ({docBookmarks.length})
                  </button>
                )}
              </div>

              <div className="mt-2.5 rounded-xl border border-stone-200 bg-stone-50/80 px-3 py-2 shadow-inner shadow-stone-100/60">
                <p className="text-[9px] font-bold uppercase tracking-[0.26em] text-stone-400">Current View</p>
                <p className="mt-1 text-xs font-semibold text-slate-900">{listSummaryLabel}</p>
              </div>
            </div>

            {navCollapsed ? (
              <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2.5">
                <div className="flex h-full min-h-[180px] items-center justify-center rounded-[18px] border border-dashed border-stone-200 bg-stone-50/70 text-center text-[9px] font-bold uppercase tracking-[0.2em] text-stone-400">
                  {listHeading}
                </div>
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2.5">
                {!docMode && (
                <>
                  {loading ? (
                    <div className="flex h-full min-h-[240px] flex-col items-center justify-center rounded-[24px] border border-dashed border-stone-200 bg-white/70 text-center">
                      <Scale className="mb-3 h-10 w-10 text-stone-300 animate-pulse" />
                      <p className="font-serif text-lg italic text-stone-400">Loading statutes...</p>
                    </div>
                  ) : orders.length === 0 ? (
                    <div className="flex h-full min-h-[240px] flex-col items-center justify-center rounded-[24px] border border-dashed border-stone-200 bg-white/70 px-6 text-center">
                      <Scale className="mb-4 h-10 w-10 text-stone-300" />
                      <p className="font-semibold text-stone-600">No sections found.</p>
                      <p className="mt-2 text-sm leading-6 text-stone-400">Try a broader search or switch off the favorites filter.</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {orders.map(order => (
                        <div
                          key={order.id}
                          onClick={() => {
                            setSelectedOrder(order);
                            setAiExplanation('');
                          }}
                          className={`group cursor-pointer rounded-[18px] border px-3 py-3 shadow-sm transition-all ${selectedOrder?.id === order.id ? 'border-amber-200 bg-amber-50/80 shadow-[0_16px_45px_rgba(217,119,6,0.12)]' : 'border-white bg-white/90 hover:-translate-y-0.5 hover:border-stone-200 hover:shadow-[0_14px_36px_rgba(15,23,42,0.08)]'}`}
                        >
                          <div className="flex items-start gap-2.5">
                            <div className={`rounded-xl px-2 py-1.5 text-center ${selectedOrder?.id === order.id ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>
                              <span className="block text-[8px] font-bold uppercase tracking-[0.22em]">SO</span>
                              <span className="block text-xs font-bold">{order.code}</span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <h3 className="font-serif text-base font-bold leading-snug text-slate-900">{order.title}</h3>
                                <button
                                  onClick={(e) => toggleFavorite(e, order)}
                                  className={`rounded-full p-1.5 transition-colors ${order.is_favorite ? 'text-amber-500' : 'text-stone-300 hover:bg-stone-100 hover:text-stone-500'}`}
                                >
                                  <Bookmark className={`w-3.5 h-3.5 ${order.is_favorite ? 'fill-amber-500' : ''}`} />
                                </button>
                              </div>
                              <p className="mt-1.5 line-clamp-3 text-xs leading-5 text-stone-500">{order.content}</p>
                              <div className="mt-2 flex items-center justify-between text-[9px] font-semibold uppercase tracking-[0.18em] text-stone-400">
                                <span>{order.is_favorite ? 'Saved' : 'Read'}</span>
                                <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {docMode && (
                <>
                  {visibleDocContent.length === 0 ? (
                    <div className="flex h-full min-h-[240px] flex-col items-center justify-center rounded-[24px] border border-dashed border-stone-200 bg-white/70 px-6 text-center">
                      <FileText className="mb-4 h-10 w-10 text-stone-300" />
                      <p className="font-semibold text-stone-600">
                        {showDocBookmarksOnly
                          ? (currentDocBookmarkCount === 0 ? 'No bookmarked passages yet.' : 'No bookmarked passages found.')
                          : docVersion === 'draft'
                            ? 'No draft constitution saved yet.'
                            : 'No document matches found.'}
                      </p>
                      <p className="mt-2 text-sm leading-6 text-stone-400">
                        {docVersion === 'draft'
                          ? 'Upload Draft Constitution in Settings, then return to this page.'
                          : 'Refine your search or switch back to the full constitution view.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {visibleDocContent.map(item => {
                        const bookmark = docBookmarkMap.get(getDocBookmarkKey(item.id, docVersion))
                          || docBookmarkMap.get(getDocBookmarkKey(item.id, 'main'));
                        const resultLabel = getDocResultLabel(item.text);
                        const badgeHeading = resultLabel ? 'SO' : item.page ? 'Page' : 'Text';
                        const badgeValue = resultLabel ? resultLabel.replace(/^SO\s+/i, '') : item.page ?? 'Excerpt';

                        return (
                          <div
                            key={item.id}
                            onClick={() => {
                              setSelectedDocItem(item);
                              setAiExplanation('');
                            }}
                            className={`group cursor-pointer rounded-[18px] border px-3 py-3 shadow-sm transition-all ${selectedDocItem?.id === item.id ? 'border-amber-200 bg-amber-50/80 shadow-[0_16px_45px_rgba(217,119,6,0.12)]' : 'border-white bg-white/90 hover:-translate-y-0.5 hover:border-stone-200 hover:shadow-[0_14px_36px_rgba(15,23,42,0.08)]'}`}
                          >
                            <div className="flex items-start gap-2.5">
                              <div className={`rounded-xl px-2 py-1.5 text-center ${selectedDocItem?.id === item.id ? 'bg-amber-100 text-amber-800' : 'bg-emerald-50 text-emerald-700'}`}>
                                <span className="block text-[8px] font-bold uppercase tracking-[0.22em]">{badgeHeading}</span>
                                <span className="block text-xs font-bold">{badgeValue}</span>
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-stone-400">{resultLabel || 'Constitution passage'}</p>
                                    <p className="mt-1.5 line-clamp-3 font-serif text-sm leading-6 text-slate-800">{getDocExcerptText(item.text)}</p>
                                  </div>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleDocBookmark(item);
                                    }}
                                    className={`rounded-full p-1.5 transition-colors ${bookmark ? 'text-amber-500' : 'text-stone-300 hover:bg-stone-100 hover:text-stone-500'}`}
                                    title={bookmark ? 'Remove bookmark' : 'Add bookmark'}
                                  >
                                    <Bookmark className={`w-3.5 h-3.5 ${bookmark ? 'fill-amber-500' : ''}`} />
                                  </button>
                                </div>

                                <div className="mt-2 flex items-center justify-between gap-2">
                                  {bookmark?.note ? (
                                    <p className="line-clamp-2 rounded-xl border border-amber-100 bg-amber-50 px-2 py-1.5 text-[9px] leading-4 text-amber-700">
                                      Note: {bookmark.note}
                                    </p>
                                  ) : (
                                    <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-stone-400">Open excerpt</p>
                                  )}
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedDocItem(item);
                                        setAiExplanation('');
                                        setShowFullDoc(true);
                                      }}
                                      className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2 py-1 text-[8px] font-bold uppercase tracking-[0.16em] text-stone-600 transition hover:border-stone-300 hover:bg-stone-50"
                                      title="Read this result in full-page context"
                                    >
                                      <AlignJustify className="w-3 h-3" /> Full Page
                                    </button>
                                    <ChevronRight className="w-3.5 h-3.5 shrink-0 text-stone-400 transition-transform group-hover:translate-x-0.5" />
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
                )}
              </div>
            )}
            </>
            )}
          </div>

          <div className={`relative min-h-[420px] md:min-h-[620px] flex-1 ${hasSelection ? 'flex' : 'hidden md:flex'} flex-col overflow-visible rounded-[20px] border border-stone-200/80 bg-white/80 shadow-[0_14px_40px_rgba(15,23,42,0.06)] backdrop-blur-xl md:rounded-[28px]`}>
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.03]">
              <Scale className="w-96 h-96 text-slate-900" />
            </div>

            <div className="border-b border-stone-200/80 bg-white/80 px-4 py-4 backdrop-blur-xl md:hidden">
              <button
                onClick={() => {
                  setSelectedOrder(null);
                  setSelectedDocItem(null);
                }}
                className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-4 py-2 text-sm font-semibold text-stone-600 shadow-sm"
              >
                <ArrowLeft className="w-4 h-4" /> Back to List
              </button>
            </div>

            <div className="relative z-0 flex-1 overflow-visible px-5 py-6 min-h-[360px] pb-12 md:overflow-y-auto md:px-8 md:py-8">
              {selectedOrder && !docMode && (
                <div className="mx-auto max-w-4xl space-y-6">
                  <div className="rounded-[30px] border border-stone-200 bg-[linear-gradient(135deg,_rgba(255,251,235,0.95),_rgba(255,255,255,0.98))] p-6 shadow-[0_22px_60px_rgba(15,23,42,0.08)] md:p-8">
                    <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                      <div className="max-w-2xl">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.22em] text-amber-700">
                          <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-800">Standing Order</span>
                          {selectedOrder.is_favorite && <span className="rounded-full border border-amber-200 bg-white px-3 py-1 text-amber-700">Saved</span>}
                        </div>
                        <h2 className="mt-4 font-serif text-[2.2rem] font-bold tracking-tight text-slate-900 md:text-5xl">{selectedOrder.code}</h2>
                        <p className="mt-4 text-base leading-7 text-stone-600 md:text-lg md:leading-8">{selectedOrder.title}</p>
                      </div>

                      <div className="flex flex-wrap gap-3 lg:justify-end">
                        <button
                          onClick={(e) => toggleFavorite(e, selectedOrder)}
                          className={`inline-flex items-center gap-2 rounded-full border px-5 py-3 text-sm font-semibold transition ${selectedOrder.is_favorite ? 'border-amber-200 bg-amber-100 text-amber-800 hover:bg-amber-200' : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:bg-stone-50'}`}
                        >
                          <Bookmark className={`w-4 h-4 ${selectedOrder.is_favorite ? 'fill-amber-700' : ''}`} />
                          {selectedOrder.is_favorite ? 'Saved Section' : 'Save Section'}
                        </button>
                        <button
                          onClick={() => handleAskAI(selectedOrder.content, selectedOrder.code)}
                          disabled={aiLoading}
                          className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {aiLoading ? <BookOpen className="w-4 h-4 animate-pulse" /> : <Bot className="w-4 h-4" />}
                          {aiLoading ? 'Explaining...' : 'Explain Clearly'}
                        </button>
                      </div>
                    </div>
                  </div>

                  <article className="rounded-[28px] border border-stone-200 bg-[linear-gradient(180deg,_#ffffff_0%,_#fdfaf7_100%)] px-5 py-7 shadow-[0_14px_32px_rgba(15,23,42,0.04)] md:px-10 md:py-12">
                    <div className="mb-8 border-b border-stone-200 pb-6">
                      <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-stone-400">Official Text</p>
                      <h3 className="mt-3 font-serif text-2xl font-bold text-slate-900 md:text-3xl">{selectedOrder.title}</h3>
                    </div>

                    <p className="whitespace-pre-wrap font-serif text-[1.18rem] leading-[2.1rem] tracking-[0.01em] text-stone-700 md:text-[1.24rem] md:leading-[2.3rem]">{selectedOrder.content}</p>

                    {selectedOrder.tags && (
                      <div className="mt-10 flex flex-wrap gap-2 border-t border-stone-200 pt-6">
                        {selectedOrder.tags.map(tag => (
                          <span key={tag} className="rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-stone-600">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </article>
                </div>
              )}

              {selectedDocItem && docMode && (
                <div className="mx-auto max-w-4xl space-y-6">
                  <div className="rounded-[26px] border border-stone-200 bg-[linear-gradient(135deg,_rgba(236,253,245,0.82),_rgba(255,255,255,0.98))] p-5 shadow-[0_18px_48px_rgba(15,23,42,0.06)] md:p-8">
                    <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
                      <div className="max-w-2xl">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.22em] text-emerald-700">
                          <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-800">Constitution Excerpt</span>
                          {selectedDocItem.page && <span className="rounded-full border border-stone-200 bg-white px-3 py-1 text-stone-600">Page {selectedDocItem.page}</span>}
                          {selectedDocBookmark?.soLabel && <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-amber-700">{selectedDocBookmark.soLabel}</span>}
                        </div>
                        <h2 className="mt-4 font-serif text-[2rem] font-bold tracking-tight text-slate-900 md:text-4xl">{selectedDocSummaryLabel}</h2>
                        <p className="mt-3 text-sm leading-7 text-stone-600 md:text-base md:leading-8">
                          Read this excerpt in a calmer format, save a note to your bookmark, or jump straight into the full constitution context.
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-3 xl:justify-end">
                        <button
                          onClick={() => {
                            setSelectedDocItem(null);
                            setAiExplanation('');
                          }}
                          className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-5 py-3 text-sm font-semibold text-stone-700 transition hover:border-stone-300 hover:bg-stone-50"
                        >
                          <ArrowLeft className="w-4 h-4" /> Back to Results
                        </button>
                        <button
                          onClick={() => setShowFullDoc(true)}
                          className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-5 py-3 text-sm font-semibold text-stone-700 transition hover:border-stone-300 hover:bg-stone-50"
                        >
                          <AlignJustify className="w-4 h-4" /> Read Full Page
                        </button>
                        <button
                          onClick={() => toggleDocBookmark(selectedDocItem)}
                          className={`inline-flex items-center gap-2 rounded-full border px-5 py-3 text-sm font-semibold transition ${isSelectedDocBookmarked ? 'border-amber-200 bg-amber-100 text-amber-800 hover:bg-amber-200' : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50'}`}
                        >
                          <Bookmark className={`w-4 h-4 ${isSelectedDocBookmarked ? 'fill-amber-700' : ''}`} />
                          {isSelectedDocBookmarked ? 'Bookmarked' : 'Bookmark'}
                        </button>
                        <button
                          onClick={() => handleAskAI(selectedDocItem.text, 'Document Excerpt')}
                          disabled={aiLoading}
                          className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {aiLoading ? <BookOpen className="w-4 h-4 animate-pulse" /> : <Bot className="w-4 h-4" />}
                          {aiLoading ? 'Explaining...' : 'Explain Clearly'}
                        </button>
                      </div>
                    </div>
                  </div>

                  <article className="rounded-[28px] border border-amber-200/70 bg-[linear-gradient(180deg,_rgba(255,251,235,0.75),_rgba(255,255,255,1))] p-2 shadow-[0_16px_38px_rgba(15,23,42,0.05)]">
                    <div className="rounded-[24px] bg-white px-5 py-7 md:px-10 md:py-12">
                      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-5">
                        <div className="flex items-center gap-2 text-stone-500">
                          <ScrollText className="w-5 h-5 text-amber-600" />
                          <span className="text-sm font-semibold">Selected excerpt</span>
                        </div>
                        {selectedDocItem.page && (
                          <span className="rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-xs font-bold uppercase tracking-[0.18em] text-stone-600">Page {selectedDocItem.page}</span>
                        )}
                      </div>

                      <p className="whitespace-pre-wrap font-serif text-[1.2rem] leading-[2rem] tracking-[0.01em] text-stone-700 md:text-[1.25rem] md:leading-[2.2rem]">{selectedDocExcerptText}</p>
                    </div>
                  </article>

                  <div className={`grid gap-4 ${isSelectedDocBookmarked ? 'xl:grid-cols-[1.25fr_0.95fr]' : ''}`}>
                    {isSelectedDocBookmarked && (
                    <div className="rounded-[28px] border border-stone-200 bg-white p-6 shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-stone-400">Bookmark Note</p>
                          <h4 className="mt-2 text-lg font-semibold text-slate-900">Personal reflection or follow-up</h4>
                        </div>
                        {selectedDocBookmark?.soLabel && (
                          <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold uppercase tracking-[0.18em] text-amber-700">{selectedDocBookmark.soLabel}</span>
                        )}
                      </div>

                      <textarea
                        value={bookmarkNoteDraft}
                        onChange={(e) => setBookmarkNoteDraft(e.target.value)}
                        placeholder="Add a note for why this section matters, how it applies, or what needs follow-up."
                        className="mt-4 w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm leading-7 text-stone-700 outline-none transition focus:border-amber-300 focus:bg-white focus:ring-2 focus:ring-amber-100"
                        rows={5}
                      />

                      <div className="mt-4 flex flex-wrap justify-end gap-3">
                        <button
                          onClick={() => upsertDocBookmark(selectedDocItem, bookmarkNoteDraft)}
                          className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
                        >
                          <Bookmark className="w-4 h-4" /> Save Bookmark Note
                        </button>
                        <button
                          onClick={() => removeDocBookmark(selectedDocItem.id)}
                          className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-white px-5 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-50"
                        >
                          <X className="w-4 h-4" /> Remove Bookmark
                        </button>
                      </div>
                    </div>
                    )}

                    <div className="rounded-[28px] border border-stone-200 bg-white p-6 shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
                      <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-stone-400">Reading Tools</p>
                      <div className="mt-4 space-y-4 text-sm leading-7 text-stone-600">
                        {!isSelectedDocBookmarked && (
                          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
                            <p className="font-semibold text-amber-800">Bookmark to add notes</p>
                            <p className="mt-1 text-amber-700">The follow-up note panel appears after this excerpt is bookmarked.</p>
                          </div>
                        )}
                        <div className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3">
                          <p className="font-semibold text-slate-900">Context jump</p>
                          <p className="mt-1">Use Full Context to read surrounding pages without losing this selected clause.</p>
                        </div>
                        <div className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3">
                          <p className="font-semibold text-slate-900">Selected reference</p>
                          <p className="mt-1">{selectedDocBookmark?.soLabel || (selectedDocItem.page ? `Page ${selectedDocItem.page}` : 'General excerpt')}.</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {!selectedOrder && !selectedDocItem && (
                <div className="flex h-full items-center justify-center px-4 py-8">
                  <div className="w-full max-w-3xl rounded-[36px] border border-stone-200 bg-white/90 px-8 py-10 text-center shadow-[0_25px_80px_rgba(15,23,42,0.08)]">
                    <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-[28px] bg-slate-900 text-white shadow-lg">
                      <Library className="w-10 h-10" />
                    </div>
                    <h3 className="font-serif text-3xl font-bold text-slate-900">{docMode ? 'Select a passage to start reading' : 'Select a section to open the reader'}</h3>
                    <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-stone-500 md:text-base">
                      {docMode
                        ? 'Choose any constitution passage from the left to read it in a paper-style layout, save a bookmark, add notes, or open the full document around it.'
                        : 'Choose a standing order from the library to read the full text, save it for later, or ask AI for a simpler explanation.'}
                    </p>
                    <div className="mt-8 grid gap-3 text-left sm:grid-cols-3">
                      <div className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-4">
                        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-stone-400">Search</p>
                        <p className="mt-2 text-sm leading-6 text-stone-600">Use the navigator to search by section title, content, or SO number.</p>
                      </div>
                      <div className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-4">
                        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-stone-400">Save</p>
                        <p className="mt-2 text-sm leading-6 text-stone-600">Bookmark sections that need quick return during meetings or pastoral planning.</p>
                      </div>
                      <div className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-4">
                        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-stone-400">Explain</p>
                        <p className="mt-2 text-sm leading-6 text-stone-600">Use AI explanation for plainer interpretation when language is dense or formal.</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {(selectedOrder || selectedDocItem) && (
                <div className="mx-auto mt-8 max-w-4xl">
                  {aiLoading && (
                    <div className="flex items-center gap-3 rounded-[26px] border border-slate-200 bg-white px-6 py-5 shadow-sm animate-pulse">
                      <Bot className="w-5 h-5 text-slate-400" />
                      <span className="font-medium text-slate-500">Analyzing legal text and simplifying the meaning...</span>
                    </div>
                  )}
                  {aiExplanation && !aiLoading && (
                    <div className="rounded-[30px] border border-slate-200 bg-[linear-gradient(135deg,_rgba(248,250,252,1),_rgba(255,251,235,0.55))] p-6 shadow-[0_22px_60px_rgba(15,23,42,0.08)] md:p-8">
                      <h4 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.28em] text-slate-500">
                        <Bot className="w-4 h-4 text-amber-600" /> AI Simplification
                      </h4>
                      <p className="mt-4 text-sm leading-8 text-slate-700 md:text-base">{aiExplanation}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StandingOrders;
