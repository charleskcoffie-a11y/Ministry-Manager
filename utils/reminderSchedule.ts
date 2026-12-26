import type { Reminder } from '../types';

type Schedule = Pick<Reminder, 'start_date' | 'frequency' | 'is_active' | 'last_done_at'>;

const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();

/** The nth occurrence, at the same local clock time. The 31st becomes the last day of shorter months. */
const occurrence = (start: Date, frequency: Reminder['frequency'], n: number): Date => {
  const at = (year: number, month: number, day: number) =>
    new Date(year, month, day, start.getHours(), start.getMinutes());
  if (frequency === 'Daily' || frequency === 'Weekly') {
    return at(start.getFullYear(), start.getMonth(), start.getDate() + n * (frequency === 'Weekly' ? 7 : 1));
  }
  const months = start.getMonth() + n * (frequency === 'Yearly' ? 12 : 1);
  const year = start.getFullYear() + Math.floor(months / 12);
  const month = months % 12;
  return at(year, month, Math.min(start.getDate(), daysInMonth(year, month)));
};

/** Index of the latest occurrence at or before now, or -1 when the first is still ahead. */
const latestIndex = (start: Date, frequency: Reminder['frequency'], now: Date): number => {
  if (start > now) return -1;
  if (frequency === 'One-time') return 0;
  const days = (now.getTime() - start.getTime()) / 86_400_000;
  const perOccurrence = { Daily: 1, Weekly: 7, Monthly: 28, Yearly: 365 }[frequency];
  let n = Math.ceil(days / perOccurrence) + 1; // never too low, then step back
  while (n > 0 && occurrence(start, frequency, n) > now) n -= 1;
  return n;
};

export interface ReminderTiming {
  /** The occurrence that has arrived and is not done yet. */
  due: Date | null;
  /** The next occurrence still ahead. */
  next: Date | null;
}

export const reminderTiming = (reminder: Schedule, now = new Date()): ReminderTiming => {
  const start = new Date(reminder.start_date);
  if (!reminder.is_active || Number.isNaN(start.getTime())) return { due: null, next: null };
  const n = latestIndex(start, reminder.frequency, now);
  const latest = n < 0 ? null : n === 0 ? start : occurrence(start, reminder.frequency, n);
  const done = latest && reminder.last_done_at && new Date(reminder.last_done_at) >= latest;
  return {
    due: latest && !done ? latest : null,
    next: n < 0 ? start : reminder.frequency === 'One-time' ? null : occurrence(start, reminder.frequency, n + 1),
  };
};

/** Value for a datetime-local input, in local time. */
export const toLocalInput = (value: Date | string): string => {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** A local date and time (YYYY-MM-DDTHH:mm) as an exact moment for the database. */
export const fromLocalInput = (value: string): string =>
  new Date(value.length === 10 ? `${value}T09:00` : value).toISOString();
