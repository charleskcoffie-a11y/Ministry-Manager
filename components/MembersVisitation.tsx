import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, Cake, CalendarCheck, Flower2, Footprints, Loader2, MapPin, Pencil, Phone, Plus, Search, Trash2, UserPlus, Users,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import { ChurchMember, MemberBereavement, MemberVisit } from '../types';
import { useLocalDay } from '../hooks/useLocalDay';
import {
  BEREAVEMENT_CARE_DAYS, VisitDue, daysBetween, formatDate, latestVisits, relativeDay, upcomingAnniversaries, upcomingBirthdays, visitDue,
} from '../utils/pastoralCare';
import {
  BereavementForm, BereavementValues, Dialog, MemberForm, MemberValues, VisitForm, VisitValues,
} from './MemberCareForms';

type Table = 'church_members' | 'member_visits' | 'member_bereavements';
type Tab = 'care' | 'members' | 'visits';

type OpenDialog =
  | { kind: 'member'; member?: ChurchMember }
  | { kind: 'details'; memberId: string }
  | { kind: 'visit'; visit?: MemberVisit; memberId?: string; backTo?: string }
  | { kind: 'bereavement'; bereavement?: MemberBereavement; memberId?: string; backTo?: string }
  | { kind: 'delete'; table: Table; id: string; title: string; message: string; backTo?: string };

const VISITS_SOON_DAYS = 14;
const DATES_AHEAD_DAYS = 30;
const PAGE_SIZE = 1000;

const isMissingTable = (error: { code?: string }) => error.code === 'PGRST205' || error.code === '42P01';

// Supabase returns at most 1,000 rows per request, so read page by page.
const fetchAll = async <T,>(table: Table): Promise<T[]> => {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase.from(table).select('*').order('id').range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
};

const card = 'bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm';
const muted = 'text-slate-500 dark:text-slate-400';
const secondaryButton =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700';
const primaryButton =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm bg-teal-700 text-white hover:bg-teal-800';
const iconButton = 'p-2.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700';

const dueText = (due: VisitDue): string => {
  switch (due.reason) {
    case 'bereaved': return 'Bereaved, no visit since';
    case 'never': return 'No visit recorded yet';
    default:
      if (due.daysUntil < 0) return `Due ${formatDate(due.dueOn)} (${-due.daysUntil} ${due.daysUntil === -1 ? 'day' : 'days'} overdue)`;
      return due.daysUntil === 0 ? 'Due today' : `Due ${formatDate(due.dueOn)} (${relativeDay(due.daysUntil).toLowerCase()})`;
  }
};

const Section: React.FC<{ icon: React.ElementType; title: string; count: number; empty: string; children: React.ReactNode }> = ({ icon: Icon, title, count, empty, children }) => (
  <section className={`${card} p-4 sm:p-5`}>
    <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white mb-2">
      <Icon className="w-5 h-5 text-teal-700 dark:text-teal-400" />
      {title}
      {count > 0 && <span className={`text-sm font-semibold ${muted}`}>{count}</span>}
    </h2>
    {count > 0
      ? <ul className="divide-y divide-slate-100 dark:divide-slate-700">{children}</ul>
      : <p className={`text-sm ${muted}`}>{empty}</p>}
  </section>
);

const MembersVisitation: React.FC = () => {
  const today = useLocalDay();
  const [members, setMembers] = useState<ChurchMember[]>([]);
  const [visits, setVisits] = useState<MemberVisit[]>([]);
  const [bereavements, setBereavements] = useState<MemberBereavement[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'needs-setup' | 'error'>('loading');
  const [tab, setTab] = useState<Tab>('care');
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [deleteState, setDeleteState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });

  const load = useCallback(async () => {
    try {
      const [m, v, b] = await Promise.all([
        fetchAll<ChurchMember>('church_members'),
        fetchAll<MemberVisit>('member_visits'),
        fetchAll<MemberBereavement>('member_bereavements'),
      ]);
      setMembers(m.sort((x, y) => x.full_name.localeCompare(y.full_name)));
      setVisits(v.sort((x, y) => y.visit_date.localeCompare(x.visit_date) || (y.created_at ?? '').localeCompare(x.created_at ?? '')));
      setBereavements(b.sort((x, y) => y.date_of_death.localeCompare(x.date_of_death)));
      setStatus('ready');
    } catch (error: any) {
      setStatus(isMissingTable(error) ? 'needs-setup' : 'error');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const memberById = useMemo(() => new Map(members.map(m => [m.id, m] as const)), [members]);
  const lastVisit = useMemo(() => latestVisits(visits), [visits]);
  const dueByMember = useMemo(() => {
    const due = new Map<string, VisitDue>();
    for (const member of members) {
      const next = visitDue(member, lastVisit.get(member.id), bereavements, today);
      if (next) due.set(member.id, next);
    }
    return due;
  }, [members, lastVisit, bereavements, today]);

  const order = { bereaved: 0, 'follow-up': 1, regular: 1, never: 2 };
  const allDue = [...dueByMember.values()].sort((a, b) => order[a.reason] - order[b.reason] || a.daysUntil - b.daysUntil);
  const dueNow = allDue.filter(d => d.daysUntil <= 0);
  const dueSoon = allDue.filter(d => d.daysUntil > 0 && d.daysUntil <= VISITS_SOON_DAYS);
  const birthdays = upcomingBirthdays(members, today, DATES_AHEAD_DAYS);
  const anniversaries = upcomingAnniversaries(members, bereavements, today, DATES_AHEAD_DAYS);
  const recentLosses = bereavements.filter(b =>
    memberById.get(b.member_id)?.is_active && daysBetween(b.date_of_death, today) <= BEREAVEMENT_CARE_DAYS);

  const groups = [...new Set(members.map(m => m.group_name).filter((g): g is string => Boolean(g)))].sort();
  const inactiveCount = members.filter(m => !m.is_active).length;
  const query = search.trim().toLowerCase();
  const matches = (member?: ChurchMember) =>
    !query || [member?.full_name, member?.phone, member?.address, member?.group_name].some(v => v?.toLowerCase().includes(query));
  const shownMembers = members.filter(m => (showInactive || m.is_active) && matches(m));
  const shownVisits = visits.filter(v => matches(memberById.get(v.member_id)));

  const closeDialog = useCallback(() => {
    setDeleteState({ busy: false, error: null });
    setDialog(current => {
      const backTo = current && 'backTo' in current ? current.backTo : undefined;
      return backTo ? { kind: 'details', memberId: backTo } : null;
    });
  }, []);

  const save = async (table: Table, values: MemberValues | VisitValues | BereavementValues, id?: string): Promise<string | null> => {
    const { data, error } = id
      ? await supabase.from(table).update(values).eq('id', id).select('id')
      : await supabase.from(table).insert([values]).select('id');
    if (error || !data?.length) return 'This could not be saved. Check your connection and try again.';
    await load();
    closeDialog();
    return null;
  };

  const remove = async () => {
    if (dialog?.kind !== 'delete') return;
    setDeleteState({ busy: true, error: null });
    const { data, error } = await supabase.from(dialog.table).delete().eq('id', dialog.id).select('id');
    if (error || !data?.length) {
      setDeleteState({ busy: false, error: 'This could not be deleted. Check your connection and try again.' });
      return;
    }
    await load();
    closeDialog();
  };

  const nameButton = (member: ChurchMember) => (
    <button type="button" onClick={() => setDialog({ kind: 'details', memberId: member.id })} className="font-semibold text-left text-slate-900 dark:text-slate-100 hover:text-teal-700 dark:hover:text-teal-400 break-words">
      {member.full_name}
    </button>
  );

  const dueRow = (due: VisitDue) => (
    <li key={due.member.id} className="py-3 flex items-center gap-3">
      <div className="flex-1 min-w-0">
        {nameButton(due.member)}
        <p className={`text-sm ${due.daysUntil < 0 || due.reason === 'bereaved' ? 'text-red-700 dark:text-red-300' : muted}`}>{dueText(due)}</p>
        {due.lastVisit && <p className={`text-xs ${muted}`}>Last: {due.lastVisit.visit_type}, {formatDate(due.lastVisit.visit_date)}</p>}
      </div>
      {due.member.phone && (
        <a href={`tel:${due.member.phone.replace(/[^\d+]/g, '')}`} aria-label={`Call ${due.member.full_name}`} className={iconButton}><Phone className="w-5 h-5" /></a>
      )}
      <button type="button" onClick={() => setDialog({ kind: 'visit', memberId: due.member.id })} aria-label={`Record a visit to ${due.member.full_name}`} className="shrink-0 px-3 py-2 rounded-lg text-sm font-semibold bg-teal-50 text-teal-800 hover:bg-teal-100 dark:bg-teal-900/40 dark:text-teal-200 dark:hover:bg-teal-900/70">
        Visited
      </button>
    </li>
  );

  if (status === 'loading') {
    return <div className="flex justify-center py-24"><Loader2 aria-label="Loading members" className="w-8 h-8 animate-spin text-teal-700" /></div>;
  }

  if (status !== 'ready') {
    return (
      <div className={`${card} max-w-xl mx-auto mt-8 p-6 text-center`}>
        <AlertCircle className="w-10 h-10 mx-auto mb-3 text-amber-600" />
        <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
          {status === 'needs-setup' ? 'One setup step is needed' : 'Members could not be loaded'}
        </h1>
        <p className={`mb-4 ${muted}`}>
          {status === 'needs-setup'
            ? 'The members tables are not in the database yet. The administrator needs to run sql/members_visitation.sql in the Supabase SQL Editor.'
            : 'Check your connection and try again.'}
        </p>
        <button type="button" className={primaryButton} onClick={() => { setStatus('loading'); void load(); }}>Try again</button>
      </div>
    );
  }

  const details = dialog?.kind === 'details' ? memberById.get(dialog.memberId) : undefined;

  return (
    <div className="space-y-5 pb-28 lg:pb-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">Members &amp; Visits</h1>
          <p className={`text-sm mt-1 ${muted}`}>Private to your account. Other users of the app cannot see these records.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondaryButton} onClick={() => setDialog({ kind: 'member' })}><UserPlus className="w-4 h-4" />Add member</button>
          {members.some(m => m.is_active) && (
            <>
              <button type="button" className={secondaryButton} onClick={() => setDialog({ kind: 'bereavement' })}><Flower2 className="w-4 h-4" />Bereavement</button>
              <button type="button" className={primaryButton} onClick={() => setDialog({ kind: 'visit' })}><Plus className="w-4 h-4" />Record visit</button>
            </>
          )}
        </div>
      </header>

      {members.length === 0 ? (
        <div className={`${card} p-8 text-center`}>
          <Users className="w-10 h-10 mx-auto mb-3 text-teal-700 dark:text-teal-400" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">No members yet</h2>
          <p className={`mt-1 mb-4 ${muted}`}>Add a member to start tracking visits, birthdays and bereavements.</p>
          <button type="button" className={primaryButton} onClick={() => setDialog({ kind: 'member' })}><UserPlus className="w-4 h-4" />Add your first member</button>
        </div>
      ) : (
        <>
          <div role="tablist" aria-label="Members and visits" className="flex gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 sm:w-fit">
            {([['care', 'Care list'], ['members', 'Members'], ['visits', 'Visits made']] as [Tab, string][]).map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
                className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap ${tab === key ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>
                {label}
              </button>
            ))}
          </div>

          {tab === 'care' && (
            <div className="grid lg:grid-cols-2 gap-5 items-start">
              <Section icon={Footprints} title="Visit now" count={dueNow.length} empty="Nobody is due a visit today.">
                {dueNow.map(dueRow)}
              </Section>
              <div className="space-y-5">
                <Section icon={CalendarCheck} title="Coming up in 2 weeks" count={dueSoon.length} empty="No visits fall due in the next 2 weeks.">
                  {dueSoon.map(dueRow)}
                </Section>
                <Section icon={Cake} title="Birthdays" count={birthdays.length} empty="No birthdays in the next 30 days.">
                  {birthdays.map(b => (
                    <li key={b.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        {nameButton(b.member)}
                        {b.years ? <p className={`text-sm ${muted}`}>Turns {b.years}</p> : null}
                      </div>
                      <p className={`text-sm text-right shrink-0 ${muted}`}><span className="font-semibold text-slate-800 dark:text-slate-200">{relativeDay(b.daysUntil)}</span><br />{formatDate(b.on, false)}</p>
                    </li>
                  ))}
                </Section>
                <Section icon={Flower2} title="Bereavements" count={recentLosses.length + anniversaries.length} empty="No recent bereavements or anniversaries in the next 30 days.">
                  {recentLosses.map(b => (
                    <li key={b.id} className="py-3">
                      {nameButton(memberById.get(b.member_id)!)}
                      <p className={`text-sm ${muted}`}>Lost {b.deceased_name}{b.relationship ? ` (${b.relationship})` : ''} on {formatDate(b.date_of_death)}</p>
                    </li>
                  ))}
                  {anniversaries.map(a => (
                    <li key={a.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        {nameButton(a.member)}
                        <p className={`text-sm ${muted}`}>{a.years} {a.years === 1 ? 'year' : 'years'} since {a.bereavement!.deceased_name}{a.bereavement!.relationship ? ` (${a.bereavement!.relationship})` : ''} died</p>
                      </div>
                      <p className={`text-sm text-right shrink-0 ${muted}`}><span className="font-semibold text-slate-800 dark:text-slate-200">{relativeDay(a.daysUntil)}</span><br />{formatDate(a.on, false)}</p>
                    </li>
                  ))}
                </Section>
              </div>
            </div>
          )}

          {tab !== 'care' && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input type="search" aria-label="Search members" placeholder="Search name, phone, address or group" value={search} onChange={e => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500" />
              </div>
              {tab === 'members' && inactiveCount > 0 && (
                <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                  <input type="checkbox" className="w-4 h-4 accent-teal-700" checked={showInactive} onChange={e => setShowInactive(e.target.checked)} />
                  Show inactive ({inactiveCount})
                </label>
              )}
            </div>
          )}

          {tab === 'members' && (
            <div className={`${card} px-4 sm:px-5`}>
              {shownMembers.length === 0 && <p className={`py-6 text-center ${muted}`}>No members match.</p>}
              <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                {shownMembers.map(m => {
                  const last = lastVisit.get(m.id);
                  const due = dueByMember.get(m.id);
                  return (
                    <li key={m.id} className="py-3 flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        {nameButton(m)}
                        <p className={`text-sm ${muted}`}>
                          {[m.group_name, last ? `Last visit ${formatDate(last.visit_date)}` : 'No visit recorded'].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      {!m.is_active
                        ? <span className={`text-xs font-semibold ${muted}`}>Inactive</span>
                        : due && due.daysUntil <= 0 && <span className="shrink-0 text-xs font-semibold px-2 py-1 rounded-md bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">Visit due</span>}
                      <button type="button" aria-label={`Edit ${m.full_name}`} className={iconButton} onClick={() => setDialog({ kind: 'member', member: m })}><Pencil className="w-4 h-4" /></button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {tab === 'visits' && (
            <div className={`${card} px-4 sm:px-5`}>
              {shownVisits.length === 0 && <p className={`py-6 text-center ${muted}`}>{query ? 'No visits match.' : 'No visits recorded yet.'}</p>}
              <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                {shownVisits.map(v => {
                  const member = memberById.get(v.member_id);
                  return (
                    <li key={v.id} className="py-3 flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        {member && nameButton(member)}
                        <p className={`text-sm ${muted}`}>{v.visit_type} · {formatDate(v.visit_date)}</p>
                        {v.notes && <p className="text-sm mt-1 text-slate-700 dark:text-slate-300 whitespace-pre-line break-words line-clamp-3">{v.notes}</p>}
                      </div>
                      <button type="button" aria-label={`Edit visit to ${member?.full_name ?? 'member'}`} className={iconButton} onClick={() => setDialog({ kind: 'visit', visit: v })}><Pencil className="w-4 h-4" /></button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}

      {dialog?.kind === 'member' && (
        <Dialog title={dialog.member ? 'Edit member' : 'Add member'} onClose={closeDialog}>
          <MemberForm member={dialog.member} groups={groups} onCancel={closeDialog} onSave={values => save('church_members', values, dialog.member?.id)} />
        </Dialog>
      )}

      {dialog?.kind === 'visit' && (
        <Dialog title={dialog.visit ? 'Edit visit' : dialog.memberId ? `Visit to ${memberById.get(dialog.memberId)?.full_name}` : 'Record visit'} onClose={closeDialog}>
          <VisitForm visit={dialog.visit} memberId={dialog.memberId} members={members} today={today} onCancel={closeDialog} onSave={values => save('member_visits', values, dialog.visit?.id)} />
        </Dialog>
      )}

      {dialog?.kind === 'bereavement' && (
        <Dialog title={dialog.bereavement ? 'Edit bereavement' : 'Record bereavement'} onClose={closeDialog}>
          <BereavementForm bereavement={dialog.bereavement} memberId={dialog.memberId} members={members} today={today} onCancel={closeDialog} onSave={values => save('member_bereavements', values, dialog.bereavement?.id)} />
        </Dialog>
      )}

      {dialog?.kind === 'delete' && (
        <Dialog title={dialog.title} onClose={closeDialog}>
          <p className="text-slate-700 dark:text-slate-300">{dialog.message}</p>
          {deleteState.error && <p role="alert" className="mt-3 text-sm font-medium text-red-700 dark:text-red-300">{deleteState.error}</p>}
          <div className="flex justify-end gap-3 mt-5">
            <button type="button" className={secondaryButton} onClick={closeDialog}>Cancel</button>
            <button type="button" disabled={deleteState.busy} onClick={remove} className="px-4 py-2.5 rounded-xl font-semibold text-sm bg-red-700 text-white hover:bg-red-800 disabled:opacity-60">Delete</button>
          </div>
        </Dialog>
      )}

      {details && (
        <MemberDetails
          member={details}
          due={dueByMember.get(details.id)}
          visits={visits.filter(v => v.member_id === details.id)}
          bereavements={bereavements.filter(b => b.member_id === details.id)}
          onClose={closeDialog}
          open={setDialog}
        />
      )}
    </div>
  );
};

const MemberDetails: React.FC<{
  member: ChurchMember;
  due?: VisitDue;
  visits: MemberVisit[];
  bereavements: MemberBereavement[];
  onClose: () => void;
  open: (dialog: OpenDialog) => void;
}> = ({ member, due, visits, bereavements, onClose, open }) => {
  const backTo = member.id;
  const heading = 'font-bold text-slate-900 dark:text-white';
  const birthday = member.birth_day && member.birth_month
    ? formatDate(`${member.birth_year ?? 2000}-${member.birth_month}-${member.birth_day}`, Boolean(member.birth_year))
    : null;

  return (
    <Dialog title={member.full_name} onClose={onClose}>
      <div className="space-y-5 text-sm text-slate-700 dark:text-slate-300">
        <div className="space-y-2">
          {!member.is_active && <p className="font-semibold">Inactive</p>}
          {member.group_name && <p className="flex items-center gap-2"><Users className="w-4 h-4 shrink-0" />{member.group_name}</p>}
          {member.phone && <p className="flex items-center gap-2"><Phone className="w-4 h-4 shrink-0" /><a className="text-teal-700 dark:text-teal-400 font-medium" href={`tel:${member.phone.replace(/[^\d+]/g, '')}`}>{member.phone}</a></p>}
          {member.address && <p className="flex items-center gap-2"><MapPin className="w-4 h-4 shrink-0" />{member.address}</p>}
          {birthday && <p className="flex items-center gap-2"><Cake className="w-4 h-4 shrink-0" />{birthday}</p>}
          {due && <p className="flex items-center gap-2"><Footprints className="w-4 h-4 shrink-0" />{dueText(due)}</p>}
          {member.notes && <p className="whitespace-pre-line break-words">{member.notes}</p>}
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" className={primaryButton} onClick={() => open({ kind: 'visit', memberId: member.id, backTo })}><Plus className="w-4 h-4" />Record visit</button>
          <button type="button" className={secondaryButton} onClick={() => open({ kind: 'bereavement', memberId: member.id, backTo })}><Flower2 className="w-4 h-4" />Bereavement</button>
          <button type="button" className={secondaryButton} onClick={() => open({ kind: 'member', member })}><Pencil className="w-4 h-4" />Edit</button>
        </div>

        {bereavements.length > 0 && (
          <div>
            <h3 className={heading}>Bereavements</h3>
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {bereavements.map(b => (
                <li key={b.id} className="py-2 flex items-start gap-1">
                  <div className="flex-1 min-w-0">
                    <p>{b.deceased_name}{b.relationship ? ` (${b.relationship})` : ''}, {formatDate(b.date_of_death)}</p>
                    {b.notes && <p className={`whitespace-pre-line break-words ${muted}`}>{b.notes}</p>}
                  </div>
                  <button type="button" aria-label="Edit bereavement" className={iconButton} onClick={() => open({ kind: 'bereavement', bereavement: b, backTo })}><Pencil className="w-4 h-4" /></button>
                  <button type="button" aria-label="Delete bereavement" className={iconButton} onClick={() => open({ kind: 'delete', table: 'member_bereavements', id: b.id, backTo, title: 'Delete bereavement?', message: `This removes the record for ${b.deceased_name}. It cannot be undone.` })}><Trash2 className="w-4 h-4" /></button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <h3 className={heading}>Visits</h3>
          {visits.length === 0 && <p className={muted}>No visit recorded yet.</p>}
          <ul className="divide-y divide-slate-100 dark:divide-slate-700">
            {visits.map(v => (
              <li key={v.id} className="py-2 flex items-start gap-1">
                <div className="flex-1 min-w-0">
                  <p>{v.visit_type}, {formatDate(v.visit_date)}</p>
                  {v.notes && <p className={`whitespace-pre-line break-words ${muted}`}>{v.notes}</p>}
                </div>
                <button type="button" aria-label="Edit visit" className={iconButton} onClick={() => open({ kind: 'visit', visit: v, backTo })}><Pencil className="w-4 h-4" /></button>
                <button type="button" aria-label="Delete visit" className={iconButton} onClick={() => open({ kind: 'delete', table: 'member_visits', id: v.id, backTo, title: 'Delete visit?', message: `This removes the visit on ${formatDate(v.visit_date)}. It cannot be undone.` })}><Trash2 className="w-4 h-4" /></button>
              </li>
            ))}
          </ul>
        </div>

        <button type="button" className="inline-flex items-center gap-2 font-semibold text-red-700 dark:text-red-400 py-2" onClick={() => open({ kind: 'delete', table: 'church_members', id: member.id, backTo, title: `Delete ${member.full_name}?`, message: 'This also deletes all of their visits and bereavements, and cannot be undone. To keep the record, edit the member and untick Active instead.' })}>
          <Trash2 className="w-4 h-4" />Delete member
        </button>
      </div>
    </Dialog>
  );
};

export default MembersVisitation;
