/**
 * Search over the uploaded constitution, which is stored as a list of paragraphs (Word) or pages (PDF).
 *
 * The main document numbers its headings twice: "13. (S.O 15) Duties of the Lay President" is number 13
 * in the printed book and S.O 15 in the contents list. The draft has lost most of its heading numbers, so
 * its headings are matched by title with those of the main document.
 */

export interface Passage {
  id: string;
  text: string;
  page?: number;
}

export interface Heading {
  /** Position in the passage list, and in that passage's text. */
  index: number;
  offset: number;
  title: string;
  /** The number in "S.O 15". */
  soNumber: number | null;
  /** The number printed in front of the heading, or null when it only numbers a clause. */
  bookNumber: number | null;
  /** True when the numbers were taken from the heading with the same title in the main document. */
  fromMain: boolean;
  /** How many passages the heading covers in the main document, for a heading matched from there. */
  mainLength?: number;
}

export interface TextRange {
  index: number;
  start: number;
  end: number;
}

export type ResultKind = 'order' | 'book-number' | 'mention' | 'phrase' | 'words';

export interface ConstitutionResult extends TextRange {
  kind: ResultKind;
  heading: Heading | null;
}

export interface ConstitutionIndex {
  passages: Passage[];
  headings: Heading[];
  /** Entries of the document's own contents list, with the heading each one names. */
  contents: Map<number, Heading>;
  references: (TextRange & { number: number })[];
  folded: string;
  /** For each folded character, its passage and its place in that passage. */
  foldedIndex: Int32Array;
  foldedOffset: Int32Array;
}

export interface SearchOutcome {
  /** Set when the search is for a Standing Order rather than for words. */
  soNumber: number | null;
  results: ConstitutionResult[];
}

// "S.O. 15", "S.O.15", "SO 15", "S. 0. 15" and "s.o. 15", but not "so 15 members".
const SO_PREFIX = String.raw`(?:S\s?[.,]?\s?[O0]\s?[.,]?|s\s?\.\s?o\s?\.?|[Ss]tanding\s+[Oo]rders?(?:\s+[Nn]o\.?)?)\s*`;
const SO_REFERENCE = new RegExp(String.raw`(^|[^A-Za-z0-9])(${SO_PREFIX})0*(\d{1,3})(?!\d)`, 'g');
// The rest of a list such as "S.O. 168, 169 and 170".
const MORE_NUMBERS = /^(?:\s*\(\w{1,3}\))*\s*(?:,|and|&)\s*(\d{2,3})(?=\s*(?:[,.;()&]|and\b|to\b|$))/;

const NUMBERED_HEADING = new RegExp(String.raw`^\W{0,4}(\d{1,3})\s*[.,]?\s*\(\s*${SO_PREFIX}(\d{1,3})\s*\)\s*(.*)$`, 's');
const DASH_HEADING = new RegExp(String.raw`(^|[^A-Za-z0-9(])${SO_PREFIX}(\d{1,3})\s*[–—:-]\s*(?=\S)`, 'g');
const PLAIN_HEADING = new RegExp(String.raw`^\s*${SO_PREFIX}(\d{1,3})(?:\s*\n|\s*$|\s+(?=[A-Z]))`);
const PRINTED_NUMBER_HEADING = /^\W{0,4}(?:\d\s+)?(\d{2,3})\s*[.,]\s*(?=[A-Z])/;

const MAX_HEADING_LENGTH = 140;
const MAX_TITLE_LENGTH = 90;
const TITLE_WORDS = 14;
const MIN_TITLE_MATCH = 0.8;
// Matches in one passage closer together than this are shown as one result.
const SAME_RESULT_DISTANCE = 160;
const WORDS_WINDOW = 400;

const LETTERS: Record<string, string> = { ɛ: 'e', ɔ: 'o', ŋ: 'n', ɖ: 'd' };

/** Folds one character: '' drops it, ' ' separates words. */
const foldCharacter = (character: string) => {
  if (/[a-z0-9]/.test(character)) return character;
  if (/['’‘`\u0300-\u036f\u00ad\ufeff]/.test(character)) return '';
  const plain = character.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const letter = LETTERS[plain] ?? plain;
  return /^[\p{L}\p{N}]+$/u.test(letter) ? letter : ' ';
};

const foldText = (text: string, onCharacter: (folded: string, offset: number) => void) => {
  // Every way of writing "S.O." before a number is folded to "so".
  const prefixes = new Map<number, number>();
  for (const match of text.matchAll(SO_REFERENCE)) {
    prefixes.set(match.index + match[1].length, match[2].length);
  }

  for (let offset = 0; offset < text.length; offset += 1) {
    const prefixLength = prefixes.get(offset);
    if (prefixLength) {
      for (const character of ' so ') onCharacter(character, offset);
      offset += prefixLength - 1;
      continue;
    }
    for (const character of foldCharacter(text[offset])) onCharacter(character, offset);
  }
};

const fold = (text: string) => {
  let folded = '';
  foldText(text, (character) => {
    if (character !== ' ' || (folded && !folded.endsWith(' '))) folded += character;
  });
  return folded.trim();
};

/** People type "so15 appeals" without capitals or dots. */
const foldQuery = (query: string) => fold(query.replace(/\bs[\s.,]*o[\s.,]*(?=\d)/gi, 'S.O. '));

const shorten = (text: string) => {
  const line = text.replace(/\ufeff/g, '').split('\n').map((part) => part.trim()).find(Boolean) ?? '';
  if (line.length <= MAX_TITLE_LENGTH) return line;
  return `${line.slice(0, line.lastIndexOf(' ', MAX_TITLE_LENGTH))}…`;
};

/** Positions of the longest run of rising values, used to tell real heading numbers from clause numbers. */
const longestRise = (values: number[]) => {
  const tails: number[] = [];
  const previous: number[] = [];
  values.forEach((value, at) => {
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (values[tails[middle]] < value) low = middle + 1;
      else high = middle;
    }
    previous[at] = low > 0 ? tails[low - 1] : -1;
    tails[low] = at;
  });

  const kept = new Set<number>();
  for (let at = tails.length ? tails[tails.length - 1] : -1; at >= 0; at = previous[at]) kept.add(at);
  return kept;
};

const byPosition = (left: { index: number; offset: number }, right: { index: number; offset: number }) =>
  left.index - right.index || left.offset - right.offset;

/** Finds "S.O" headings. The last one for a number wins, because contents lists come first. */
const findOrderHeadings = (passages: Passage[]) => {
  const byNumber = new Map<number, Heading & { rank: number }>();
  const listed: { index: number; number: number }[] = [];

  const add = (index: number, offset: number, soNumber: number, bookNumber: number | null, title: string, rank: number) => {
    if (offset === 0) listed.push({ index, number: soNumber });
    const current = byNumber.get(soNumber);
    if (current && current.rank > rank) return;
    byNumber.set(soNumber, { index, offset, soNumber, bookNumber, title: shorten(title), fromMain: false, rank });
  };

  passages.forEach(({ text }, index) => {
    const numbered = text.match(NUMBERED_HEADING);
    if (numbered) {
      const [, bookNumber, soNumber, title] = numbered;
      // Some headings have their title in the next paragraph.
      add(index, 0, Number(soNumber), Number(bookNumber), title.trim() || (passages[index + 1]?.text ?? ''), 3);
      return;
    }
    const plain = text.match(PLAIN_HEADING);
    if (plain) add(index, 0, Number(plain[1]), null, text.slice(plain[0].length), 1);
    for (const match of text.matchAll(DASH_HEADING)) {
      const end = match.index + match[0].length;
      const title = text.slice(end, end + 40);
      if (!/[A-Za-z]{3}/.test(title) || (/^[a-z(]/.test(title) && match.index > 0)) continue;
      add(index, match.index + match[1].length, Number(match[2]), null, text.slice(end), 2);
    }
  });

  const headings = [...byNumber.values()].sort(byPosition).map(({ rank: _rank, ...heading }): Heading => heading);
  const contents = new Map<number, Heading>();
  for (const { index, number } of listed) {
    const heading = headings.find((entry) => entry.soNumber === number);
    if (heading && heading.index !== index) contents.set(index, heading);
  }

  // Book numbers rise through the document; the others number a clause inside an order.
  const withBookNumber = headings.filter((heading) => heading.bookNumber !== null);
  const rising = longestRise(withBookNumber.map((heading) => heading.bookNumber!));
  withBookNumber.forEach((heading, at) => {
    if (!rising.has(at)) heading.bookNumber = null;
  });

  return { headings, contents };
};

/** Finds headings that kept only their printed number, such as "636. Charges against Lay Preachers". */
const findPrintedHeadings = (passages: Passage[]): Heading[] => {
  const found = passages.flatMap(({ text }, index): Heading[] => {
    const match = text.length <= MAX_HEADING_LENGTH ? text.match(PRINTED_NUMBER_HEADING) : null;
    if (!match) return [];
    const title = shorten(text.slice(match[0].length));
    return /[A-Za-z]{4}/.test(title)
      ? [{ index, offset: 0, title, soNumber: null, bookNumber: Number(match[1]), fromMain: false }]
      : [];
  });
  const rising = longestRise(found.map((heading) => heading.bookNumber!));
  return found.filter((_, at) => rising.has(at));
};

const titleWords = (text: string) => new Set(fold(text).split(' ').slice(0, TITLE_WORDS));

/** Finds the main document's headings in the draft by title, keeping them in the same order. */
const matchHeadings = (passages: Passage[], mainHeadings: Heading[]): Heading[] => {
  const passageWords = passages.map(({ text }) => titleWords(text.replace(PRINTED_NUMBER_HEADING, '').slice(0, 200)));

  // Titles such as "Functions" are used many times, so they don't identify a heading.
  const uses = new Map<string, number>();
  for (const { title } of mainHeadings) uses.set(fold(title), (uses.get(fold(title)) ?? 0) + 1);

  const candidates = mainHeadings.flatMap((heading, order) => {
    if (uses.get(fold(heading.title))! > 1) return [];
    const words = titleWords(heading.title);
    if (words.size < 2 && fold(heading.title).length < 7) return [];
    return passageWords.flatMap((other, index) => {
      if (Math.min(words.size, other.size) / Math.max(words.size, other.size) < MIN_TITLE_MATCH / 1.25) return [];
      let shared = 0;
      for (const word of words) if (other.has(word)) shared += 1;
      const score = (2 * shared) / (words.size + other.size);
      return score >= MIN_TITLE_MATCH ? [{ heading, order, index, score }] : [];
    });
  });

  // The best-scoring chain in which both documents move forward.
  candidates.sort((left, right) => left.index - right.index || right.order - left.order);
  const totals = candidates.map(({ score }) => score);
  const previous = candidates.map(() => -1);
  let last = -1;
  candidates.forEach((candidate, at) => {
    for (let before = 0; before < at; before += 1) {
      if (candidates[before].index >= candidate.index || candidates[before].order >= candidate.order) continue;
      if (totals[before] + candidate.score > totals[at]) {
        totals[at] = totals[before] + candidate.score;
        previous[at] = before;
      }
    }
    if (last < 0 || totals[at] > totals[last]) last = at;
  });

  const matched: Heading[] = [];
  for (let at = last; at >= 0; at = previous[at]) {
    const { heading, order, index } = candidates[at];
    const next = mainHeadings[order + 1];
    matched.push({
      ...heading,
      index,
      offset: 0,
      title: shorten(passages[index].text),
      fromMain: true,
      mainLength: next ? next.index - heading.index : 0,
    });
  }
  return matched.reverse();
};

/** True for scraps left by scanning, such as "LJ" or "r '", which are not worth showing. */
export const isScanNoise = (text: string) =>
  text.length <= 14 && !/[A-Za-z]{3}/.test(text) && text.search(SO_REFERENCE) < 0;

export const buildConstitutionIndex = (allPassages: Passage[], main?: ConstitutionIndex): ConstitutionIndex => {
  const passages = allPassages.filter(({ text }) => !isScanNoise(text));
  const { headings: orderHeadings, contents } = findOrderHeadings(passages);

  let headings = orderHeadings;
  if (main && orderHeadings.length < main.headings.length / 2) {
    const printed = findPrintedHeadings(passages);
    const matched = matchHeadings(passages, main.headings).map((heading) => {
      // A number printed in this document counts for more than the main document's.
      const own = printed.find((entry) => entry.index === heading.index);
      return own ? { ...heading, title: own.title, bookNumber: own.bookNumber } : heading;
    });
    const taken = new Set([...orderHeadings, ...matched].map((heading) => heading.index));
    headings = [
      ...orderHeadings,
      ...matched.filter((heading) => !orderHeadings.some((entry) => entry.index === heading.index)),
      ...printed.filter((heading) => !taken.has(heading.index)),
    ].sort(byPosition);

    // A small printed number that is out of order belongs to an ordinary list, not to a heading.
    const numbered = headings.filter((heading) => heading.bookNumber !== null);
    const rising = longestRise(numbered.map((heading) => heading.bookNumber!));
    const stray = new Set(numbered.filter((heading, at) => !rising.has(at) && heading.soNumber === null && heading.bookNumber! < 100));
    headings = headings.filter((heading) => !stray.has(heading));
  }

  const references = passages.flatMap(({ text }, index) =>
    [...text.matchAll(SO_REFERENCE)].flatMap((match) => {
      const start = match.index + match[1].length;
      let end = match.index + match[0].length;
      const found = [{ index, start, end, number: Number(match[3]) }];
      for (let more = text.slice(end).match(MORE_NUMBERS); more; more = text.slice(end).match(MORE_NUMBERS)) {
        end += more[0].length;
        found.push({ index, start: end - more[1].length, end, number: Number(more[1]) });
      }
      return found;
    })
  );

  const characters: string[] = [' '];
  const foldedIndex: number[] = [0];
  const foldedOffset: number[] = [0];
  passages.forEach(({ text }, index) => {
    if (contents.has(index)) return;
    foldText(`${text} `, (character, offset) => {
      if (character === ' ' && characters[characters.length - 1] === ' ') return;
      characters.push(character);
      foldedIndex.push(index);
      foldedOffset.push(offset);
    });
  });

  return {
    passages,
    headings,
    contents,
    references,
    folded: characters.join(''),
    foldedIndex: Int32Array.from(foldedIndex),
    foldedOffset: Int32Array.from(foldedOffset),
  };
};

/** Reads "s.o15", "SO 15", "S.O. 15 (3)", "standing order 15" and "15" as Standing Order 15. */
export const parseSoNumber = (query: string) => {
  const match = query.match(
    /^\s*(?:standing\s*orders?|s[\s.,]*[o0])?[\s.,:-]*(?:no\.?|number|#)?[\s.,:-]*0*(\d{1,3})[\s.,]*(?:\(\s*\w{1,3}\s*\)\s*)*$/i
  );
  return match && Number(match[1]) > 0 ? Number(match[1]) : null;
};

/** The heading that a place in the document comes under. */
export const headingAt = (index: ConstitutionIndex, passageIndex: number, offset = 0): Heading | null => {
  let low = 0;
  let high = index.headings.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (byPosition(index.headings[middle], { index: passageIndex, offset }) <= 0) low = middle + 1;
    else high = middle;
  }
  const heading = low > 0 ? index.headings[low - 1] : null;
  // The draft has headings the main document lacks, so a matched one can't be trusted far past its own length.
  if (heading?.mainLength !== undefined && passageIndex - heading.index > heading.mainLength * 2 + 10) return null;
  return heading;
};

const toRange = (index: ConstitutionIndex, from: number, to: number): TextRange => {
  const passage = index.foldedIndex[from];
  // A phrase can run on into the next paragraph; the result then marks its first part.
  let last = to - 1;
  while (last > from && index.foldedIndex[last] !== passage) last -= 1;
  return { index: passage, start: index.foldedOffset[from], end: index.foldedOffset[last] + 1 };
};

/** Every place where the words start, in folded positions. Numbers must match whole. */
const findAll = (folded: string, words: string) => {
  const target = ` ${words}${/\d$/.test(words) ? ' ' : ''}`;
  const found: number[] = [];
  for (let at = folded.indexOf(target); at >= 0; at = folded.indexOf(target, at + 1)) found.push(at + 1);
  return found;
};

const headingsFirst = (index: ConstitutionIndex, results: ConstitutionResult[]) => {
  const isHeading = ({ index: at, heading }: ConstitutionResult) =>
    heading?.index === at && index.passages[at].text.length <= MAX_HEADING_LENGTH;
  return [...results.filter(isHeading), ...results.filter((result) => !isHeading(result))];
};

const searchText = (index: ConstitutionIndex, query: string): ConstitutionResult[] => {
  const phrase = foldQuery(query);
  if (phrase.length < 2) return [];

  const toResult = (kind: ResultKind, from: number, to: number): ConstitutionResult => {
    const range = toRange(index, from, to);
    return { ...range, kind, heading: headingAt(index, range.index, range.start) };
  };

  const phraseResults: ConstitutionResult[] = [];
  let shownAt = -Infinity;
  for (const at of findAll(index.folded, phrase)) {
    const isSamePassage = shownAt >= 0 && index.foldedIndex[at] === index.foldedIndex[shownAt];
    if (isSamePassage && at - shownAt <= SAME_RESULT_DISTANCE) continue;
    phraseResults.push(toResult('phrase', at, at + phrase.length));
    shownAt = at;
  }
  const tokens = [...new Set(phrase.replace(/\bso (?=\d)/g, 'so_').split(' '))].map((token) => token.replace('_', ' '));
  if (phraseResults.length > 0 || tokens.length < 2) return headingsFirst(index, phraseResults);

  // No exact phrase, so show places where all the words are close together.
  const positions = tokens.map((token) => findAll(index.folded, token));
  if (positions.some((list) => list.length === 0)) return [];
  const rarest = positions.reduce((least, list) => (list.length < least.length ? list : least));

  const wordResults: ConstitutionResult[] = [];
  const shown = new Set<number>();
  for (const at of rarest) {
    if (shown.has(index.foldedIndex[at])) continue;
    const nearest = positions.map((list) =>
      list.reduce((best, place) => (Math.abs(place - at) < Math.abs(best - at) ? place : best))
    );
    if (Math.max(...nearest) - Math.min(...nearest) > WORDS_WINDOW) continue;
    wordResults.push(toResult('words', at, at + tokens[positions.indexOf(rarest)].length));
    shown.add(index.foldedIndex[at]);
  }
  return headingsFirst(index, wordResults);
};

export const searchConstitution = (index: ConstitutionIndex, query: string): SearchOutcome => {
  const soNumber = parseSoNumber(query);
  if (soNumber === null) return { soNumber, results: searchText(index, query) };

  const headingResult = (heading: Heading, kind: ResultKind): ConstitutionResult => ({
    index: heading.index,
    start: heading.offset,
    end: heading.offset,
    kind,
    heading,
  });
  const orders = index.headings.filter((heading) => heading.soNumber === soNumber);
  const numbered = index.headings.filter((heading) => heading.bookNumber === soNumber && heading.soNumber !== soNumber);
  const headingIndexes = new Set([...orders, ...numbered].map((heading) => heading.index));
  const seen = new Set<number>();
  const mentions = index.references.filter((reference) => {
    if (reference.number !== soNumber || seen.has(reference.index)) return false;
    if (headingIndexes.has(reference.index) || index.contents.has(reference.index)) return false;
    seen.add(reference.index);
    return true;
  });

  return {
    soNumber,
    results: [
      ...orders.map((heading) => headingResult(heading, 'order')),
      ...numbered.map((heading) => headingResult(heading, 'book-number')),
      ...mentions.map(({ index: at, start, end }): ConstitutionResult => ({
        index: at, start, end, kind: 'mention', heading: headingAt(index, at, start),
      })),
    ],
  };
};

/** The parts of each passage to highlight for a search, joined where they touch. */
export const findHighlights = (index: ConstitutionIndex, query: string): Map<number, TextRange[]> => {
  const highlights = new Map<number, TextRange[]>();
  const add = (range: TextRange) => highlights.set(range.index, [...(highlights.get(range.index) ?? []), range]);
  if (!query.trim()) return highlights;

  const soNumber = parseSoNumber(query);
  if (soNumber !== null) {
    index.references.filter((reference) => reference.number === soNumber).forEach(add);
    return highlights;
  }

  const phrase = foldQuery(query);
  if (phrase.length < 2) return highlights;
  const whole = findAll(index.folded, phrase);
  const targets = whole.length > 0
    ? [{ words: phrase, places: whole }]
    : phrase.split(' ').filter((word) => word.length > 2 || /\d/.test(word)).map((words) => ({ words, places: findAll(index.folded, words) }));

  for (const { words, places } of targets) {
    for (const at of places) {
      let from = at;
      const end = at + words.length;
      while (from < end) {
        const range = toRange(index, from, end);
        add(range);
        const passage = range.index;
        while (from < end && index.foldedIndex[from] === passage) from += 1;
      }
    }
  }

  for (const [at, ranges] of highlights) {
    const joined: TextRange[] = [];
    for (const range of ranges.sort((left, right) => left.start - right.start)) {
      const last = joined[joined.length - 1];
      if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
      else joined.push({ ...range });
    }
    highlights.set(at, joined);
  }
  return highlights;
};
