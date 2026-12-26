import type { Reminder } from '../types';

const pad = (n: number) => String(n).padStart(2, '0');

// No time zone: the phone shows the reminder at the same clock time wherever it is.
const localStamp = (d: Date) =>
  `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

const escapeText = (text: string) =>
  text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

// Calendar lines may hold at most 75 bytes; longer ones continue after a space.
const fold = (line: string) => {
  const encoder = new TextEncoder();
  let out = '';
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 73) { out += '\r\n '; size = 1; }
    out += char;
    size += bytes;
  }
  return out;
};

const repeatRule = (reminder: Reminder, start: Date): string | null => {
  const day = start.getDate();
  // For the 29th to 31st, use the last day that exists in shorter months.
  const lastValid = `BYMONTHDAY=${Array.from({ length: day - 27 }, (_, i) => 28 + i).join(',')};BYSETPOS=-1`;
  switch (reminder.frequency) {
    case 'Daily': return 'FREQ=DAILY';
    case 'Weekly': return 'FREQ=WEEKLY';
    case 'Monthly': return day > 28 ? `FREQ=MONTHLY;${lastValid}` : 'FREQ=MONTHLY';
    case 'Yearly': return start.getMonth() === 1 && day === 29
      ? 'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1' : 'FREQ=YEARLY';
    default: return null;
  }
};

/** Counseling reminders name people, so alerts and calendars show only a general title. */
export const publicTitle = (reminder: Reminder) =>
  reminder.category === 'Counseling' ? 'Counseling reminder' : reminder.title;

export const reminderToIcs = (reminder: Reminder, now = new Date()): string => {
  const start = new Date(reminder.start_date);
  const end = new Date(start.getTime() + 30 * 60_000);
  const rule = repeatRule(reminder, start);
  const notes = reminder.category === 'Counseling' ? '' : reminder.notes?.trim();
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ministry Manager//Reminders//EN',
    'BEGIN:VEVENT',
    `UID:${reminder.id}@ministry-manager`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART:${localStamp(start)}`,
    `DTEND:${localStamp(end)}`,
    ...(rule ? [`RRULE:${rule}`] : []),
    `SUMMARY:${escapeText(publicTitle(reminder))}`,
    ...(notes ? [`DESCRIPTION:${escapeText(notes)}`] : []),
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(publicTitle(reminder))}`, 'TRIGGER:PT0S', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(fold).join('\r\n');
};

/** Downloads a calendar file, which phones open in their calendar app. */
export const addToCalendar = (reminder: Reminder): void => {
  const file = new File([reminderToIcs(reminder)], 'reminder.ics', { type: 'text/calendar' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};
