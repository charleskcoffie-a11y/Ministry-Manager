import { ChurchMember, MemberBereavement, MemberVisit } from '../types';

// All dates here are plain YYYY-MM-DD strings in the user's own time zone.

export const BEREAVEMENT_CARE_DAYS = 90;

const pad = (n: number) => String(n).padStart(2, '0');

const parse = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return { y, m, d };
};

const toUtc = (key: string) => {
  const { y, m, d } = parse(key);
  return Date.UTC(y, m - 1, d);
};

export const daysBetween = (from: string, to: string): number =>
  Math.round((toUtc(to) - toUtc(from)) / 86400000);

export const addDays = (key: string, days: number): string =>
  new Date(toUtc(key) + days * 86400000).toISOString().slice(0, 10);

export const formatDate = (key: string, withYear = true): string => {
  const { y, m, d } = parse(key);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
  });
};

export const relativeDay = (days: number): string => {
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return days > 0 ? `In ${days} days` : `${-days} days ago`;
};

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

// 29 February is kept on 28 February in ordinary years.
const occurrence = (year: number, month: number, day: number) =>
  `${year}-${pad(month)}-${pad(month === 2 && day === 29 && !isLeap(year) ? 28 : day)}`;

/** The next time a yearly date comes round, counting today. */
export const nextYearly = (month: number, day: number, today: string): string => {
  const year = parse(today).y;
  const thisYear = occurrence(year, month, day);
  return thisYear >= today ? thisYear : occurrence(year + 1, month, day);
};

export const isRealDay = (month: number, day: number, year = 2000): boolean => {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

export interface VisitDue {
  member: ChurchMember;
  lastVisit?: MemberVisit;
  dueOn: string;
  daysUntil: number;
  reason: 'bereaved' | 'never' | 'follow-up' | 'regular';
}

export interface UpcomingDate {
  id: string;
  member: ChurchMember;
  on: string;
  daysUntil: number;
  years?: number;
  bereavement?: MemberBereavement;
}

const isLater = (a: MemberVisit, b: MemberVisit) =>
  a.visit_date > b.visit_date ||
  (a.visit_date === b.visit_date && (a.created_at ?? '') > (b.created_at ?? ''));

export const latestVisits = (visits: MemberVisit[]): Map<string, MemberVisit> => {
  const latest = new Map<string, MemberVisit>();
  for (const visit of visits) {
    const current = latest.get(visit.member_id);
    if (!current || isLater(visit, current)) latest.set(visit.member_id, visit);
  }
  return latest;
};

/**
 * When a member should next be visited, or null if no visit is planned.
 * A recent bereavement with no visit since comes first, then a follow-up date
 * set at the last visit, then the member's regular interval.
 */
export const visitDue = (
  member: ChurchMember,
  lastVisit: MemberVisit | undefined,
  bereavements: MemberBereavement[],
  today: string
): VisitDue | null => {
  if (!member.is_active) return null;
  const due = (dueOn: string, reason: VisitDue['reason']): VisitDue => ({
    member, lastVisit, dueOn, reason, daysUntil: daysBetween(today, dueOn),
  });

  const unvisitedLoss = bereavements
    .filter(b =>
      b.member_id === member.id &&
      b.date_of_death <= today &&
      daysBetween(b.date_of_death, today) <= BEREAVEMENT_CARE_DAYS &&
      (!lastVisit || lastVisit.visit_date < b.date_of_death))
    .sort((a, b) => a.date_of_death.localeCompare(b.date_of_death))[0];
  if (unvisitedLoss) return due(unvisitedLoss.date_of_death, 'bereaved');

  if (lastVisit?.follow_up_on) return due(lastVisit.follow_up_on, 'follow-up');
  if (!member.visit_every_days) return null;
  return lastVisit
    ? due(addDays(lastVisit.visit_date, member.visit_every_days), 'regular')
    : due(today, 'never');
};

export const upcomingBirthdays = (members: ChurchMember[], today: string, within: number): UpcomingDate[] =>
  members
    .filter(m => m.is_active && m.birth_day && m.birth_month)
    .map(member => {
      const on = nextYearly(member.birth_month!, member.birth_day!, today);
      return {
        id: member.id,
        member,
        on,
        daysUntil: daysBetween(today, on),
        years: member.birth_year ? parse(on).y - member.birth_year : undefined,
      };
    })
    .filter(b => b.daysUntil <= within)
    .sort((a, b) => a.daysUntil - b.daysUntil || a.member.full_name.localeCompare(b.member.full_name));

/** Yearly remembrance dates. The first is one year after the death. */
export const upcomingAnniversaries = (
  members: ChurchMember[],
  bereavements: MemberBereavement[],
  today: string,
  within: number
): UpcomingDate[] => {
  const byId = new Map(members.filter(m => m.is_active).map(m => [m.id, m] as const));
  return bereavements
    .flatMap(bereavement => {
      const member = byId.get(bereavement.member_id);
      if (!member) return [];
      const { y, m, d } = parse(bereavement.date_of_death);
      const on = nextYearly(m, d, today);
      const years = parse(on).y - y;
      const daysUntil = daysBetween(today, on);
      if (years < 1 || daysUntil > within) return [];
      return [{ id: bereavement.id, member, on, daysUntil, years, bereavement }];
    })
    .sort((a, b) => a.daysUntil - b.daysUntil);
};
