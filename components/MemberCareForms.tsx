import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';
import { ChurchMember, MemberBereavement, MemberVisit, VisitType } from '../types';
import { isRealDay } from '../utils/pastoralCare';

export const VISIT_TYPES: VisitType[] = [
  'Home visit', 'Hospital visit', 'Bereavement visit', 'Home communion', 'Phone call', 'Other',
];

const INTERVALS = [
  { days: 7, label: 'Every week' },
  { days: 14, label: 'Every 2 weeks' },
  { days: 30, label: 'Every month' },
  { days: 60, label: 'Every 2 months' },
  { days: 90, label: 'Every 3 months' },
  { days: 180, label: 'Every 6 months' },
  { days: 365, label: 'Every year' },
];

const MONTHS = Array.from({ length: 12 }, (_, i) =>
  new Date(2000, i, 1).toLocaleDateString(undefined, { month: 'long' }));

const inputClass =
  'mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500';
const labelClass = 'block text-sm font-medium text-slate-700 dark:text-slate-300';

const blankToNull = (value: string) => value.trim() || null;

export const Dialog: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col bg-white dark:bg-slate-800 rounded-t-2xl sm:rounded-2xl shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-700">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white min-w-0 break-words">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-2 -mr-2 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>,
    document.body
  );
};

// Each form's onSave returns an error message, or null once it is saved.
type Save<T> = (values: T) => Promise<string | null>;

const FormShell: React.FC<{
  submitLabel: string;
  onCancel: () => void;
  onSubmit: () => Promise<string | null>;
  children: React.ReactNode;
}> = ({ submitLabel, onCancel, onSubmit, children }) => {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const problem = await onSubmit();
    if (problem) {
      setError(problem);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {children}
      {error && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 rounded-lg px-3 py-2">{error}</p>}
      <div className="flex justify-end gap-3 pt-2">
        <button type="button" onClick={onCancel} className="px-4 py-2.5 rounded-xl font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700">Cancel</button>
        <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl font-semibold bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60 flex items-center gap-2">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}{submitLabel}
        </button>
      </div>
    </form>
  );
};

export type MemberValues = Omit<ChurchMember, 'id' | 'created_at'>;

export const MemberForm: React.FC<{
  member?: ChurchMember;
  groups: string[];
  onSave: Save<MemberValues>;
  onCancel: () => void;
}> = ({ member, groups, onSave, onCancel }) => {
  const [name, setName] = useState(member?.full_name ?? '');
  const [phone, setPhone] = useState(member?.phone ?? '');
  const [address, setAddress] = useState(member?.address ?? '');
  const [group, setGroup] = useState(member?.group_name ?? '');
  const [day, setDay] = useState(String(member?.birth_day ?? ''));
  const [month, setMonth] = useState(String(member?.birth_month ?? ''));
  const [year, setYear] = useState(String(member?.birth_year ?? ''));
  const [interval, setInterval] = useState(String(member ? member.visit_every_days ?? '' : 90));
  const [notes, setNotes] = useState(member?.notes ?? '');
  const [active, setActive] = useState(member?.is_active ?? true);

  const intervals = interval && !INTERVALS.some(i => String(i.days) === interval)
    ? [...INTERVALS, { days: Number(interval), label: `Every ${interval} days` }]
    : INTERVALS;

  const submit = async () => {
    if (!name.trim()) return 'Please enter a name.';
    if (Boolean(day) !== Boolean(month)) return 'Please choose both the day and the month of the birthday.';
    if (year && !day) return 'Please add the day and month of the birthday, or leave the year empty.';
    if (year && (!/^\d{4}$/.test(year) || +year < 1900 || +year > new Date().getFullYear())) return 'Please check the year of birth.';
    if (day && !isRealDay(+month, +day, year ? +year : undefined)) return 'That birthday is not a real date.';
    return onSave({
      full_name: name.trim(),
      phone: blankToNull(phone),
      address: blankToNull(address),
      group_name: blankToNull(group),
      birth_day: day ? +day : null,
      birth_month: month ? +month : null,
      birth_year: year ? +year : null,
      visit_every_days: interval ? +interval : null,
      notes: blankToNull(notes),
      is_active: active,
    });
  };

  return (
    <FormShell submitLabel={member ? 'Save changes' : 'Add member'} onCancel={onCancel} onSubmit={submit}>
      <label className={labelClass}>Full name
        <input className={inputClass} value={name} onChange={e => setName(e.target.value)} required autoFocus={!member} />
      </label>
      <div className="grid sm:grid-cols-2 gap-4">
        <label className={labelClass}>Phone
          <input className={inputClass} type="tel" value={phone} onChange={e => setPhone(e.target.value)} />
        </label>
        <label className={labelClass}>Class or group
          <input className={inputClass} list="member-groups" value={group} onChange={e => setGroup(e.target.value)} />
          <datalist id="member-groups">{groups.map(g => <option key={g} value={g} />)}</datalist>
        </label>
      </div>
      <label className={labelClass}>Address
        <input className={inputClass} value={address} onChange={e => setAddress(e.target.value)} />
      </label>
      <fieldset>
        <legend className={labelClass}>Birthday (year is optional)</legend>
        <div className="grid grid-cols-[1fr_1.6fr_1.1fr] gap-2">
          <select aria-label="Birthday day" className={inputClass} value={day} onChange={e => setDay(e.target.value)}>
            <option value="">Day</option>
            {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>
          <select aria-label="Birthday month" className={inputClass} value={month} onChange={e => setMonth(e.target.value)}>
            <option value="">Month</option>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
          <input aria-label="Birthday year" className={inputClass} inputMode="numeric" maxLength={4} placeholder="Year" value={year} onChange={e => setYear(e.target.value.trim())} />
        </div>
      </fieldset>
      <label className={labelClass}>How often to visit
        <select className={inputClass} value={interval} onChange={e => setInterval(e.target.value)}>
          {intervals.map(i => <option key={i.days} value={i.days}>{i.label}</option>)}
          <option value="">No regular visits</option>
        </select>
      </label>
      <label className={labelClass}>Notes
        <textarea className={inputClass} rows={3} value={notes} onChange={e => setNotes(e.target.value)} />
      </label>
      {member && (
        <label className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-300">
          <input type="checkbox" className="mt-0.5 w-5 h-5 accent-teal-700" checked={active} onChange={e => setActive(e.target.checked)} />
          <span>Active member. Untick for someone who has moved away or died, to keep their record without reminders.</span>
        </label>
      )}
    </FormShell>
  );
};

export type VisitValues = Omit<MemberVisit, 'id' | 'created_at'>;

export const VisitForm: React.FC<{
  visit?: MemberVisit;
  memberId?: string;
  members: ChurchMember[];
  today: string;
  onSave: Save<VisitValues>;
  onCancel: () => void;
}> = ({ visit, memberId, members, today, onSave, onCancel }) => {
  const [member, setMember] = useState(visit?.member_id ?? memberId ?? '');
  const [date, setDate] = useState(visit?.visit_date ?? today);
  const [type, setType] = useState<VisitType>(visit?.visit_type ?? 'Home visit');
  const [notes, setNotes] = useState(visit?.notes ?? '');
  const [followUp, setFollowUp] = useState(visit?.follow_up_on ?? '');

  const submit = async () => {
    if (!member) return 'Please choose a member.';
    if (!date) return 'Please enter the date of the visit.';
    if (date > today) return 'The visit date is in the future. Record a visit once it has been made.';
    if (followUp && followUp <= date) return 'The next visit must be after this one.';
    return onSave({
      member_id: member,
      visit_date: date,
      visit_type: type,
      notes: blankToNull(notes),
      follow_up_on: followUp || null,
    });
  };

  return (
    <FormShell submitLabel={visit ? 'Save changes' : 'Record visit'} onCancel={onCancel} onSubmit={submit}>
      {!visit && !memberId && (
        <label className={labelClass}>Member
          <select className={inputClass} value={member} onChange={e => setMember(e.target.value)} required>
            <option value="">Choose a member</option>
            {members.filter(m => m.is_active).map(m => (
              <option key={m.id} value={m.id}>{m.full_name}{m.group_name ? ` (${m.group_name})` : ''}</option>
            ))}
          </select>
        </label>
      )}
      <div className="grid sm:grid-cols-2 gap-4">
        <label className={labelClass}>Date of visit
          <input className={inputClass} type="date" max={today} value={date} onChange={e => setDate(e.target.value)} required />
        </label>
        <label className={labelClass}>Type
          <select className={inputClass} value={type} onChange={e => setType(e.target.value as VisitType)}>
            {VISIT_TYPES.map(t => <option key={t}>{t}</option>)}
          </select>
        </label>
      </div>
      <label className={labelClass}>Notes
        <textarea className={inputClass} rows={4} value={notes} onChange={e => setNotes(e.target.value)} />
      </label>
      <label className={labelClass}>Visit again on (optional)
        <input className={inputClass} type="date" value={followUp} onChange={e => setFollowUp(e.target.value)} />
        <span className="block mt-1 text-xs font-normal text-slate-500 dark:text-slate-400">Leave empty to use this member's usual interval.</span>
      </label>
    </FormShell>
  );
};

export type BereavementValues = Omit<MemberBereavement, 'id' | 'created_at'>;

export const BereavementForm: React.FC<{
  bereavement?: MemberBereavement;
  memberId?: string;
  members: ChurchMember[];
  today: string;
  onSave: Save<BereavementValues>;
  onCancel: () => void;
}> = ({ bereavement, memberId, members, today, onSave, onCancel }) => {
  const [member, setMember] = useState(bereavement?.member_id ?? memberId ?? '');
  const [name, setName] = useState(bereavement?.deceased_name ?? '');
  const [relationship, setRelationship] = useState(bereavement?.relationship ?? '');
  const [date, setDate] = useState(bereavement?.date_of_death ?? '');
  const [notes, setNotes] = useState(bereavement?.notes ?? '');

  const submit = async () => {
    if (!member) return 'Please choose the bereaved member.';
    if (!name.trim()) return 'Please enter the name of the person who died.';
    if (!date) return 'Please enter the date of death.';
    if (date > today) return 'The date of death is in the future.';
    return onSave({
      member_id: member,
      deceased_name: name.trim(),
      relationship: blankToNull(relationship),
      date_of_death: date,
      notes: blankToNull(notes),
    });
  };

  return (
    <FormShell submitLabel={bereavement ? 'Save changes' : 'Record bereavement'} onCancel={onCancel} onSubmit={submit}>
      {!bereavement && !memberId && (
        <label className={labelClass}>Bereaved member
          <select className={inputClass} value={member} onChange={e => setMember(e.target.value)} required>
            <option value="">Choose a member</option>
            {members.filter(m => m.is_active).map(m => (
              <option key={m.id} value={m.id}>{m.full_name}{m.group_name ? ` (${m.group_name})` : ''}</option>
            ))}
          </select>
        </label>
      )}
      <label className={labelClass}>Name of the person who died
        <input className={inputClass} value={name} onChange={e => setName(e.target.value)} required />
      </label>
      <div className="grid sm:grid-cols-2 gap-4">
        <label className={labelClass}>Relationship to member
          <input className={inputClass} placeholder="Mother, husband, child…" value={relationship} onChange={e => setRelationship(e.target.value)} />
        </label>
        <label className={labelClass}>Date of death
          <input className={inputClass} type="date" max={today} value={date} onChange={e => setDate(e.target.value)} required />
        </label>
      </div>
      <label className={labelClass}>Notes
        <textarea className={inputClass} rows={3} value={notes} onChange={e => setNotes(e.target.value)} />
      </label>
    </FormShell>
  );
};
