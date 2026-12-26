// Date-only values ("2026-12-27") must be read as local days. `new Date('2026-12-27')`
// means midnight UTC, which shows as the day before anywhere west of Greenwich.
export const dayKey = (date: Date): string =>
  [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');

export const parseDay = (key: string): Date => {
  const [year, month, day] = key.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
};

export const formatDay = (key: string | null | undefined, options: Intl.DateTimeFormatOptions): string => {
  if (!key) return '';
  const date = parseDay(key);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, options);
};

export const nextSunday = (from: Date = new Date()): string =>
  dayKey(new Date(from.getFullYear(), from.getMonth(), from.getDate() + ((7 - from.getDay()) % 7)));
