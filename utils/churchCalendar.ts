// Church-year dates, calculated for any year. Dates are local calendar days.

export type SeasonId =
  | 'EPIPHANY' | 'LENT' | 'HOLY_WEEK' | 'EASTER'
  | 'PENTECOST' | 'ORDINARY_TIME' | 'ADVENT' | 'CHRISTMAS';

export interface SpecialDay {
  date: string; // YYYY-MM-DD
  scripture: string;
  theme: string;
  seasonId: SeasonId;
  calendarTag: string;
  importance: 'special' | 'major';
}

const toKey = (date: Date): string => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0'),
].join('-');

const fromKey = (key: string): Date => new Date(`${key}T00:00:00`);

const addDays = (date: Date, days: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** Western Easter Sunday (Meeus/Jones/Butcher). */
export const easterSunday = (year: number): Date => {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(year, Math.floor(n / 31) - 1, (n % 31) + 1);
};

export const churchYearDates = (year: number) => {
  const easter = easterSunday(year);
  const christmas = new Date(year, 11, 25);
  // Fourth Sunday before Christmas Day; when Christmas is a Sunday it is not counted.
  const adventStart = addDays(christmas, -(christmas.getDay() || 7) - 21);
  return {
    epiphany: new Date(year, 0, 6),
    ashWednesday: addDays(easter, -46),
    palmSunday: addDays(easter, -7),
    easter,
    ascension: addDays(easter, 39),
    pentecost: addDays(easter, 49),
    trinitySunday: addDays(easter, 56),
    adventStart,
    christmas,
  };
};

/** The church season for a local calendar day, given as a Date or YYYY-MM-DD. */
export const seasonIdForDate = (value: Date | string): SeasonId => {
  const date = typeof value === 'string' ? fromKey(value) : value;
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dates = churchYearDates(day.getFullYear());
  if (day < dates.epiphany || day >= dates.christmas) return 'CHRISTMAS';
  if (day < dates.ashWednesday) return 'EPIPHANY';
  if (day < dates.palmSunday) return 'LENT';
  if (day < dates.easter) return 'HOLY_WEEK';
  if (day < dates.pentecost) return 'EASTER';
  if (day.getTime() === dates.pentecost.getTime()) return 'PENTECOST';
  if (day < dates.adventStart) return 'ORDINARY_TIME';
  return 'ADVENT';
};

/** Special days of a calendar year in date order, at most one per date. */
export const specialDaysForYear = (year: number): SpecialDay[] => {
  const { epiphany, ashWednesday, palmSunday, easter, ascension, pentecost,
    trinitySunday, adventStart, christmas } = churchYearDates(year);
  const day = (
    date: Date, calendarTag: string, scripture: string, theme: string,
    importance: SpecialDay['importance'] = 'major',
  ): SpecialDay => ({
    date: toKey(date), scripture, theme, seasonId: seasonIdForDate(date), calendarTag, importance,
  });

  // Earlier entries win when two observances share a date (Aldersgate Day can be Pentecost).
  const days = [
    day(new Date(year, 0, 1), 'New Year’s Day', 'Psalm 90:12', 'Number Our Days', 'special'),
    day(epiphany, 'Epiphany', 'Matthew 2:10-11', 'Christ Revealed to the Nations'),
    day(ashWednesday, 'Ash Wednesday', 'Joel 2:12-13', 'Return to Me'),
    day(palmSunday, 'Palm Sunday', 'Matthew 21:1-11', 'Welcoming the King'),
    day(addDays(easter, -3), 'Maundy Thursday', 'John 13:34-35', 'Love One Another'),
    day(addDays(easter, -2), 'Good Friday', 'Isaiah 53:4-6', 'The Suffering Servant'),
    day(easter, 'Resurrection Sunday', 'Matthew 28:5-6', 'He Is Risen'),
    day(ascension, 'Ascension Day', 'Acts 1:8-9', 'Sent as Witnesses'),
    day(pentecost, 'Pentecost Sunday', 'Acts 2:1-4', 'Filled with the Spirit'),
    day(trinitySunday, 'Trinity Sunday', '2 Corinthians 13:14', 'Grace, Love and Fellowship'),
    day(new Date(year, 4, 24), 'Aldersgate Day', 'Romans 8:15-16', 'A Heart Strangely Warmed', 'special'),
    day(adventStart, 'First Sunday of Advent', 'Isaiah 9:2', 'Hope'),
    day(addDays(adventStart, 7), 'Second Sunday of Advent', 'Isaiah 40:3-5', 'Prepare the Way'),
    day(addDays(adventStart, 14), 'Third Sunday of Advent', 'Philippians 4:4-5', 'Rejoice'),
    day(addDays(adventStart, 21), 'Fourth Sunday of Advent', 'Matthew 1:22-23', 'God with Us'),
    day(christmas, 'Christmas Day', 'Luke 2:10-11', 'Good News of Great Joy'),
  ];
  return days
    .filter((entry, index) => days.findIndex(other => other.date === entry.date) === index)
    .sort((a, b) => a.date.localeCompare(b.date));
};

export const specialDayFor = (dateKey: string): SpecialDay | undefined =>
  specialDaysForYear(Number(dateKey.slice(0, 4))).find(day => day.date === dateKey);

/** The next special days on or after a date, one year's worth. */
export const upcomingSpecialDays = (fromDateKey: string): SpecialDay[] => {
  const year = Number(fromDateKey.slice(0, 4));
  return [
    ...specialDaysForYear(year).filter(day => day.date >= fromDateKey),
    ...specialDaysForYear(year + 1).filter(day => day.date.slice(4) < fromDateKey.slice(4)),
  ];
};
