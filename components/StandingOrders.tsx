import * as React from 'react';
import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import ConstitutionBrowser, { type ConstitutionDocument } from './ConstitutionBrowser';
import StandingOrderLibrary from './StandingOrderLibrary';
import { getOfflineDocuments, type SavedDocument } from '../services/offlineLibrary';
import { supabase } from '../supabaseClient';
import { shouldUseSavedCopy } from '../utils/connection';

const loadDocuments = async (): Promise<SavedDocument[]> => {
  if (shouldUseSavedCopy()) return getOfflineDocuments();

  const { data, error } = await supabase
    .from('uploaded_documents')
    .select('id,filename,content')
    .in('id', ['standing_orders', 'standing_orders_draft']);
  if (!error) return (data ?? []) as SavedDocument[];

  const saved = await getOfflineDocuments();
  if (saved.length > 0) return saved;
  throw error;
};

const toDocument = (saved: SavedDocument | undefined, idPrefix = ''): ConstitutionDocument | null => {
  if (!saved || !Array.isArray(saved.content) || saved.content.length === 0) return null;
  return {
    fileName: saved.filename,
    content: saved.content.map((passage) => ({
      ...passage,
      id: passage.id.startsWith(idPrefix) ? passage.id : `${idPrefix}${passage.id}`,
    })),
  };
};

const StandingOrders = () => {
  const [documents, setDocuments] = useState<{ main: ConstitutionDocument | null; draft: ConstitutionDocument | null } | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  const load = useCallback(async () => {
    setHasFailed(false);
    try {
      const saved = await loadDocuments();
      setDocuments({
        main: toDocument(saved.find((document) => document.id === 'standing_orders')),
        // Main and draft passages are numbered alike, so the draft's get a prefix.
        draft: toDocument(saved.find((document) => document.id === 'standing_orders_draft'), 'draft-'),
      });
    } catch (error) {
      console.error('Could not load the constitution:', error);
      setHasFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (hasFailed) {
    return (
      <div className="mx-auto mt-16 max-w-md text-center">
        <p role="alert" className="text-stone-800 dark:text-slate-100">The constitution could not be loaded. Check your internet connection and try again.</p>
        <button onClick={load} className="mt-4 min-h-11 rounded-full bg-slate-900 px-6 font-semibold text-white hover:bg-slate-700 dark:bg-amber-400 dark:text-slate-900">
          Try again
        </button>
      </div>
    );
  }
  if (!documents) {
    return <Loader2 aria-label="Loading the constitution" className="mx-auto mt-16 h-8 w-8 animate-spin text-stone-600 dark:text-slate-300" />;
  }
  // The older table of single Standing Orders is used only when no document has been uploaded.
  return documents.main || documents.draft
    ? <ConstitutionBrowser main={documents.main} draft={documents.draft} />
    : <StandingOrderLibrary />;
};

export default StandingOrders;
