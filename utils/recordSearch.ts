import { normalizeSearchText } from './songs';

export interface SearchEntry {
  id: string;
  title: string;
  /** Text shown in the result's preview. */
  body: string;
  detail?: string;
  isPrivate?: boolean;
  /** Short names that identify the entry exactly, such as "MHB 1". */
  keys?: string[];
  target: { path: string; state?: unknown };
}

export interface IndexedEntry extends SearchEntry {
  titleText: string;
  bodyText: string;
  exactKeys: Set<string>;
}

export interface SnippetPart {
  text: string;
  isMatch: boolean;
}

const SNIPPET_BEFORE = 60;
const SNIPPET_LENGTH = 200;
const EXACT_SCORE = 1000;

/** Folds accents and Akan letters, and writes "S.O. 60", "s.o60" and "Standing Order 60" the same way. */
const fold = (value: string) =>
  normalizeSearchText(value).replace(/\b(?:s ?o|standing orders?) ?(?=\d)/g, 'so ');

const compact = (value: string) => value.replace(/ /g, '');

export const indexEntry = (entry: SearchEntry): IndexedEntry => ({
  ...entry,
  titleText: ` ${fold([entry.title, ...(entry.keys ?? [])].join(' '))} `,
  bodyText: ` ${fold(entry.body)} `,
  exactKeys: new Set([entry.title, ...(entry.keys ?? [])].map((key) => compact(fold(key))).filter(Boolean)),
});

export const getQueryTokens = (query: string) => Array.from(new Set(fold(query).split(' ').filter(Boolean)));

// Words match from their start ("grac" finds "grace"); numbers match whole ("1" does not find "12").
const hasToken = (text: string, token: string) => text.includes(/^\d+$/.test(token) ? ` ${token} ` : ` ${token}`);

const scoreEntry = (entry: IndexedEntry, phrase: string, tokens: string[]) => {
  if (entry.exactKeys.has(compact(phrase))) return EXACT_SCORE;
  if (!tokens.every((token) => hasToken(entry.titleText, token) || hasToken(entry.bodyText, token))) return 0;
  if (hasToken(entry.titleText, phrase)) return 600;
  if (tokens.every((token) => hasToken(entry.titleText, token))) return 400;
  if (hasToken(entry.bodyText, phrase)) return 200;
  return 100;
};

export const searchEntries = (entries: IndexedEntry[], query: string) => {
  const phrase = fold(query);
  const tokens = getQueryTokens(query);
  if (compact(phrase).length < 2 && !/^\d$/.test(phrase)) return [];

  const results = entries
    .map((entry) => ({ entry, score: scoreEntry(entry, phrase, tokens) }))
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score);

  // "MHB 1" names one hymn, so leave out the many whose text merely has a "1" in it.
  const namesOneEntry = /\d/.test(phrase) && results[0]?.score === EXACT_SCORE;
  return namesOneEntry ? results.filter(({ score }) => score === EXACT_SCORE) : results;
};

/** Folds text one character at a time, keeping each folded character's place in the original. */
const foldWithPositions = (text: string) => {
  let folded = '';
  const positions: number[] = [];

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (/[\u0300-\u036f'’`]/.test(character)) continue;
    const replacement = normalizeSearchText(character) || ' ';
    folded += replacement;
    for (let count = 0; count < replacement.length; count += 1) positions.push(index);
  }

  return { folded, positions };
};

const findTokenRanges = (text: string, tokens: string[]) => {
  const { folded, positions } = foldWithPositions(text);
  const ranges: [number, number][] = [];

  for (const token of tokens) {
    const isNumber = /^\d+$/.test(token);
    for (let at = folded.indexOf(token); at >= 0; at = folded.indexOf(token, at + token.length)) {
      const startsWord = at === 0 || folded[at - 1] === ' ';
      const next = folded[at + token.length];
      if (!startsWord || (isNumber && next !== undefined && next !== ' ')) continue;
      ranges.push([positions[at], positions[at + token.length - 1] + 1]);
    }
  }

  return ranges.sort((left, right) => left[0] - right[0]);
};

/** Cuts the part of the text around the closest group of matches, marking the matched words. */
export const buildSnippet = (text: string, query: string): SnippetPart[] => {
  const ranges = findTokenRanges(text, getQueryTokens(query));

  let firstMatch = 0;
  let mostMatches = 0;
  ranges.forEach(([start], index) => {
    let count = 0;
    while (index + count < ranges.length && ranges[index + count][0] < start + SNIPPET_LENGTH - SNIPPET_BEFORE) count += 1;
    if (count > mostMatches) {
      mostMatches = count;
      firstMatch = start;
    }
  });

  let start = Math.max(0, firstMatch - SNIPPET_BEFORE);
  if (start > 0) {
    const space = text.slice(start, firstMatch).search(/\s/);
    if (space >= 0) start += space + 1;
  }
  const end = Math.min(text.length, start + SNIPPET_LENGTH);

  const parts: SnippetPart[] = [];
  let cursor = start;
  for (const [from, to] of ranges) {
    if (from < cursor || to > end) continue;
    if (from > cursor) parts.push({ text: text.slice(cursor, from), isMatch: false });
    parts.push({ text: text.slice(from, to), isMatch: true });
    cursor = to;
  }
  if (cursor < end) parts.push({ text: text.slice(cursor, end), isMatch: false });

  if (start > 0) parts.unshift({ text: '… ', isMatch: false });
  if (end < text.length) parts.push({ text: ' …', isMatch: false });
  return parts;
};
