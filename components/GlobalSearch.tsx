import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ChevronRight, Loader2, Lock, Search, X } from 'lucide-react';
import { loadSearchGroups, type SearchGroup } from '../services/searchService';
import { buildSnippet, searchEntries, type IndexedEntry } from '../utils/recordSearch';

const RESULTS_PER_GROUP = 5;

const Result: React.FC<{ entry: IndexedEntry; query: string; onOpen: () => void }> = ({ entry, query, onOpen }) => (
  <button
    onClick={onOpen}
    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-slate-700/50 transition-colors"
  >
    <div className="min-w-0 flex-1">
      <p className="font-semibold text-gray-900 dark:text-white break-words">{entry.title}</p>
      {entry.detail && <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">{entry.detail}</p>}
      {entry.isPrivate ? (
        <p className="flex items-center gap-1.5 text-sm text-gray-500 dark:text-slate-400 mt-1">
          <Lock className="w-3.5 h-3.5" /> Private entry
        </p>
      ) : (
        <p className="text-sm text-gray-600 dark:text-slate-300 mt-1 break-words">
          {buildSnippet(entry.body, query).map((part, index) =>
            part.isMatch ? (
              <mark key={index} className="rounded bg-amber-200 dark:bg-amber-400/30 text-inherit">{part.text}</mark>
            ) : (
              <React.Fragment key={index}>{part.text}</React.Fragment>
            )
          )}
        </p>
      )}
    </div>
    <ChevronRight className="w-4 h-4 shrink-0 text-gray-400" />
  </button>
);

const GlobalSearch: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const deferredQuery = useDeferredValue(query);
  const [groups, setGroups] = useState<SearchGroup[] | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    loadSearchGroups().then((loaded) => {
      if (active) setGroups(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  const changeQuery = (value: string) => {
    setQuery(value);
    setExpanded(new Set());
    // Kept in the address so that Back from a result returns to the same search.
    setSearchParams(value ? { q: value } : {}, { replace: true });
  };

  const results = useMemo(
    () =>
      (groups ?? [])
        .map(({ label, entries }) => ({ label, matches: searchEntries(entries, deferredQuery) }))
        .filter(({ matches }) => matches.length > 0)
        .sort((left, right) => right.matches[0].score - left.matches[0].score),
    [groups, deferredQuery]
  );

  const failedLabels = (groups ?? []).filter((group) => group.failed).map((group) => group.label);

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-12">
      <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 dark:text-white">Search</h1>

      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
        <input
          type="text"
          enterKeyHint="search"
          autoFocus
          aria-label="Search everything"
          placeholder="Search sermons, notes, hymns..."
          value={query}
          onChange={(event) => changeQuery(event.target.value)}
          className="w-full pl-12 pr-12 py-3.5 rounded-xl border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        {query && (
          <button
            onClick={() => changeQuery('')}
            aria-label="Clear search"
            className="absolute right-1 top-1/2 -translate-y-1/2 p-3 text-gray-400 hover:text-gray-600 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {failedLabels.length > 0 && (
        <p className="flex items-start gap-2 text-sm text-amber-800 dark:text-amber-300">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          Not searched because they could not be loaded: {failedLabels.join(', ')}. Check your internet connection and open this page again.
        </p>
      )}

      {!query.trim() ? (
        <p className="text-gray-600 dark:text-slate-300">
          Finds words in your sermons, sermon notes, ideas journal, meeting minutes, diary, hymns and the constitution.
          Counseling notes are not searched, because they are protected by your PIN.
        </p>
      ) : !groups ? (
        <p className="flex items-center gap-2 text-gray-600 dark:text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin" /> Loading your records...
        </p>
      ) : results.length === 0 ? (
        <p className="text-gray-600 dark:text-slate-300">Nothing found for "{query.trim()}". Try fewer words or a different spelling.</p>
      ) : (
        results.map(({ label, matches }) => {
          const visible = expanded.has(label) ? matches : matches.slice(0, RESULTS_PER_GROUP);
          return (
            <section key={label} aria-label={label}>
              <h2 className="font-semibold text-gray-700 dark:text-slate-200 mb-2">
                {label} <span className="font-normal text-gray-500 dark:text-slate-400">({matches.length})</span>
              </h2>
              <div className="rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 divide-y divide-gray-100 dark:divide-slate-700 overflow-hidden">
                {visible.map(({ entry }) => (
                  <Result
                    key={entry.id}
                    entry={entry}
                    query={deferredQuery}
                    onOpen={() => navigate(entry.target.path, { state: entry.target.state })}
                  />
                ))}
                {visible.length < matches.length && (
                  <button
                    onClick={() => setExpanded((current) => new Set(current).add(label))}
                    className="w-full px-4 py-3 text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-gray-50 dark:hover:bg-slate-700/50"
                  >
                    Show all {matches.length}
                  </button>
                )}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
};

export default GlobalSearch;
