import { seasonIdForDate, specialDayFor } from './churchCalendar';
import { readingPlan } from './readingPlan';

export interface DailyPlan {
  date: string;
  scripture: string;
  theme: string;
  seasonId: string;
  calendarTag: string;
  importance: string;
}

export class DailyVersePlan {
  private static years = new Map<number, Map<string, DailyPlan>>();

  // Seasons can begin in the previous year, so count from November to know how far into one each day is.
  private static planForYear(year: number): Map<string, DailyPlan> {
    const cached = this.years.get(year);
    if (cached) return cached;

    const days = new Map<string, DailyPlan>();
    let season = '';
    let day = 0;
    for (const date = new Date(year - 1, 10, 1); date.getFullYear() <= year; date.setDate(date.getDate() + 1)) {
      const key = this.localDateKey(date);
      const seasonId = seasonIdForDate(key);
      day = seasonId === season ? day + 1 : 0;
      season = seasonId;
      if (date.getFullYear() < year) continue;

      const readings = readingPlan[seasonId];
      const [scripture, theme] = readings[day % readings.length].split('|');
      days.set(key, specialDayFor(key) || {
        date: key, scripture, theme, seasonId, calendarTag: 'Daily Word', importance: 'normal',
      });
    }
    this.years.set(year, days);
    return days;
  }

  /** The reading for a YYYY-MM-DD date, or null when the date is not valid. */
  static planForDate(dateKey: string): DailyPlan | null {
    const year = Number(dateKey.slice(0, 4));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || year < 1900) return null;
    return this.planForYear(year).get(dateKey) || null;
  }

  static verseForDate(date: Date): string {
    return this.planForDate(this.localDateKey(date))!.scripture;
  }

  /** Every day of the given season, for the one under way on dateKey or else the next one. */
  static seasonDays(seasonId: string, dateKey: string): DailyPlan[] {
    const year = Number(dateKey.slice(0, 4));
    const days = [year - 1, year, year + 1, year + 2].flatMap(y => [...this.planForYear(y).values()]);
    let season: DailyPlan[] = [];
    for (const day of days) {
      if (day.seasonId === seasonId) {
        season.push(day);
      } else {
        if (season.length && season[season.length - 1].date >= dateKey) break;
        season = [];
      }
    }
    return season;
  }

  static addDays(dateKey: string, count: number): string {
    const [year, month, day] = dateKey.split('-').map(Number);
    return this.localDateKey(new Date(year, month - 1, day + count));
  }

  static localDateKey(date = new Date()): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }
}
