import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ListOrdered, Loader2, Plus } from 'lucide-react';
import { supabase } from '../supabaseClient';
import type { Program, Sermon, Task } from '../types';
import ProgramEditor from './ProgramEditor';
import ProgramManager from './ProgramManager';
import { useLocalDay } from '../hooks/useLocalDay';
import { dayKey, formatDay, parseDay } from '../utils/localDate';
import { loadServicePlans } from '../utils/servicePlans';
import type { ServicePlan } from '../utils/serviceOrders';

type Source = 'program' | 'service' | 'sermon' | 'task';

interface CalendarEvent {
  id: string;
  source: Source;
  date: string;
  title: string;
  detail: string;
  done?: boolean;
  link?: string;
  program?: Program;
}

const SOURCES: Record<Source, { name: string; dot: string; chip: string }> = {
  program: { name: 'Programs', dot: 'bg-blue-600', chip: 'bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200' },
  service: { name: 'Services', dot: 'bg-emerald-600', chip: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' },
  sermon: { name: 'Preaching', dot: 'bg-purple-600', chip: 'bg-purple-50 text-purple-800 dark:bg-purple-950 dark:text-purple-200' },
  task: { name: 'Tasks', dot: 'bg-amber-500', chip: 'bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200' },
};
const SOURCE_KEYS = Object.keys(SOURCES) as Source[];
const button = 'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold';

const toEvents = (programs: Program[], tasks: Task[], sermons: Sermon[], plans: ServicePlan[]): CalendarEvent[] => {
  const planned = new Set(plans.map(plan => `${plan.sermon_id}|${plan.service_date}`));
  return [
    ...programs.filter(program => program.date).map((program): CalendarEvent => ({
      id: `program-${program.id}`, source: 'program', date: program.date.slice(0, 10), title: program.activity_description,
      detail: [program.venue, program.lead].filter(Boolean).join(' · '), program,
    })),
    ...plans.map((plan): CalendarEvent => ({
      id: `service-${plan.id}`, source: 'service', date: plan.service_date, title: plan.occasion || 'Church service',
      detail: [plan.sermon_title, plan.preacher].filter(Boolean).join(' · '), link: `/service-planner?plan=${plan.id}`,
    })),
    // A sermon already inside that day's service plan is not listed twice.
    ...sermons.filter(sermon => sermon.date_to_preach && !planned.has(`${sermon.id}|${sermon.date_to_preach.slice(0, 10)}`))
      .map((sermon): CalendarEvent => ({
        id: `sermon-${sermon.id}`, source: 'sermon', date: sermon.date_to_preach!.slice(0, 10), title: sermon.title,
        detail: sermon.main_scripture || '', link: '/sermons',
      })),
    ...tasks.filter(task => task.task_date).map((task): CalendarEvent => ({
      id: `task-${task.id}`, source: 'task', date: task.task_date.slice(0, 10), title: task.title || task.message || 'Task',
      detail: task.category || '', done: task.status ? task.status === 'Completed' : Boolean(task.is_completed), link: '/tasks',
    })),
  ].sort((a, b) => a.date.localeCompare(b.date) || SOURCE_KEYS.indexOf(a.source) - SOURCE_KEYS.indexOf(b.source));
};

const ProgramsCalendar: React.FC = () => {
  const today = useLocalDay();
  const [tab, setTab] = useState<'calendar' | 'list'>('calendar');
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [hidden, setHidden] = useState<Source[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<string[]>([]);
  const [editing, setEditing] = useState<Partial<Program> | null>(null);

  const load = async () => {
    const [programs, tasks, sermons, plans] = await Promise.all([
      supabase.from('church_programs').select('*'),
      supabase.from('tasks').select('*'),
      supabase.from('sermons').select('id, title, main_scripture, date_to_preach').not('date_to_preach', 'is', null),
      loadServicePlans().catch(() => null),
    ]);
    setFailed([programs.error && 'programs', tasks.error && 'tasks', sermons.error && 'preaching dates', !plans && 'service plans']
      .filter((name): name is string => Boolean(name)));
    setEvents(toEvents(programs.data ?? [], tasks.data ?? [], (sermons.data ?? []) as Sermon[], plans?.plans ?? []));
    setLoading(false);
  };

  useEffect(() => { if (tab === 'calendar') void load(); }, [tab]);

  const byDay = useMemo(() => {
    const days = new Map<string, CalendarEvent[]>();
    for (const event of events) {
      if (!hidden.includes(event.source)) days.set(event.date, [...(days.get(event.date) ?? []), event]);
    }
    return days;
  }, [events, hidden]);

  const first = parseDay(`${month}-01`);
  const weeks = Math.ceil((first.getDay() + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7);
  const cells = Array.from({ length: weeks * 7 }, (_, index) =>
    dayKey(new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay() + index)));

  const changeMonth = (step: number) => {
    const next = dayKey(new Date(first.getFullYear(), first.getMonth() + step, 1));
    setMonth(next.slice(0, 7));
    setSelected(next.slice(0, 7) === today.slice(0, 7) ? today : next);
  };

  const upcoming = [...byDay.entries()].filter(([date]) => date > selected).sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([, list]) => list).filter(event => !event.done).slice(0, 6);

  const row = (event: CalendarEvent, showDate = false) => {
    const content = (
      <>
        <span className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${SOURCES[event.source].dot}`} />
        <span className="min-w-0">
          {showDate && <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400">{formatDay(event.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>}
          <span className={`block font-semibold text-slate-800 dark:text-slate-100 ${event.done ? 'line-through opacity-60' : ''}`}>{event.title}</span>
          <span className="block text-sm text-slate-500 dark:text-slate-400">{[SOURCES[event.source].name, event.detail].filter(Boolean).join(' · ')}</span>
        </span>
      </>
    );
    const className = 'w-full flex gap-3 text-left p-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700';
    return (
      <li key={event.id}>
        {event.program
          ? <button type="button" className={className} onClick={() => setEditing(event.program!)}>{content}</button>
          : <Link to={event.link!} className={className}>{content}</Link>}
      </li>
    );
  };

  return (
    <div className="pb-16 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Programs Calendar</h1>
          <p className="text-slate-500 dark:text-slate-400">Church programs, services, preaching dates and tasks together.</p>
        </div>
        <div className="flex rounded-xl bg-slate-200 dark:bg-slate-700 p-1">
          {([['calendar', 'Calendar'], ['list', 'All programs']] as const).map(([key, text]) => (
            <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === key ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'}`}>{text}</button>
          ))}
        </div>
      </div>

      {tab === 'list' ? <ProgramManager /> : (
        <>
          {failed.length > 0 && (
            <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Could not load {failed.join(', ')}. <button type="button" onClick={() => void load()} className="font-semibold underline">Try again</button>
            </p>
          )}
          <div className="grid lg:grid-cols-[2fr_1fr] gap-5 items-start">
            <section className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-3 md:p-5">
              <div className="flex items-center gap-1 mb-3">
                <h2 className="text-xl font-bold text-slate-800 dark:text-white mr-auto" aria-live="polite">{formatDay(`${month}-01`, { month: 'long', year: 'numeric' })}</h2>
                {loading && <Loader2 aria-label="Loading" className="w-5 h-5 animate-spin text-slate-400" />}
                <button type="button" onClick={() => { setMonth(today.slice(0, 7)); setSelected(today); }} className="px-3 py-2 text-sm font-semibold text-blue-700 dark:text-blue-300">Today</button>
                <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month" className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"><ChevronLeft className="w-5 h-5" /></button>
                <button type="button" onClick={() => changeMonth(1)} aria-label="Next month" className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"><ChevronRight className="w-5 h-5" /></button>
              </div>
              <div className="flex flex-wrap gap-2 mb-3">
                {SOURCE_KEYS.map(source => {
                  const shown = !hidden.includes(source);
                  return (
                    <button key={source} type="button" aria-pressed={shown}
                      onClick={() => setHidden(shown ? [...hidden, source] : hidden.filter(other => other !== source))}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-600 text-sm text-slate-700 dark:text-slate-200 ${shown ? '' : 'opacity-40 line-through'}`}>
                      <span className={`w-2.5 h-2.5 rounded-full ${SOURCES[source].dot}`} /> {SOURCES[source].name}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-7 text-center text-xs font-semibold text-slate-500 dark:text-slate-400 pb-2" aria-hidden="true">
                {cells.slice(0, 7).map(date => <span key={date}>{formatDay(date, { weekday: 'short' })}</span>)}
              </div>
              <div className="grid grid-cols-7 gap-px bg-slate-200 dark:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                {cells.map(date => {
                  const list = byDay.get(date) ?? [];
                  const outside = date.slice(0, 7) !== month;
                  return (
                    <button key={date} type="button" onClick={() => setSelected(date)} aria-pressed={date === selected}
                      aria-label={`${formatDay(date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${list.length} ${list.length === 1 ? 'entry' : 'entries'}`}
                      className={`min-w-0 min-h-14 md:min-h-24 p-1 md:p-1.5 flex flex-col items-center md:items-stretch text-left ${date === selected ? 'bg-blue-50 dark:bg-slate-600 ring-2 ring-inset ring-blue-600' : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>
                      <span className={`w-7 h-7 shrink-0 inline-flex items-center justify-center rounded-full text-sm ${date === today ? 'bg-blue-600 text-white font-bold' : outside ? 'text-slate-400 dark:text-slate-500' : 'text-slate-700 dark:text-slate-200'}`}>{Number(date.slice(8))}</span>
                      <span className="md:hidden flex gap-0.5 mt-1">{list.slice(0, 4).map(event => <span key={event.id} className={`w-1.5 h-1.5 rounded-full ${SOURCES[event.source].dot}`} />)}</span>
                      {list.slice(0, 2).map(event => <span key={event.id} className={`hidden md:block truncate rounded px-1.5 py-0.5 mt-1 text-xs ${SOURCES[event.source].chip} ${event.done ? 'line-through opacity-60' : ''}`}>{event.title}</span>)}
                      {list.length > 2 && <span className="hidden md:block text-xs text-slate-500 dark:text-slate-400 mt-1 px-1.5">{list.length - 2} more</span>}
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="space-y-5">
              <section className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-5">
                <h2 className="text-lg font-bold text-slate-800 dark:text-white">{formatDay(selected, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
                <ul className="my-3 -mx-2">{(byDay.get(selected) ?? []).map(event => row(event))}</ul>
                {!loading && !byDay.has(selected) && <p className="text-slate-500 dark:text-slate-400 mb-4">Nothing on this day.</p>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setEditing({ date: selected })} className={`${button} bg-blue-600 text-white hover:bg-blue-700`}><Plus className="w-4 h-4" /> Add program</button>
                  <Link to={`/service-planner?date=${selected}`} className={`${button} border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700`}><ListOrdered className="w-4 h-4" /> Plan service</Link>
                </div>
              </section>
              {upcoming.length > 0 && (
                <section className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-5">
                  <h2 className="text-lg font-bold text-slate-800 dark:text-white mb-2">Coming next</h2>
                  <ul className="-mx-2">{upcoming.map(event => row(event, true))}</ul>
                </section>
              )}
            </div>
          </div>
        </>
      )}
      {editing && <ProgramEditor program={editing} onClose={() => setEditing(null)} onSaved={() => void load()} />}
    </div>
  );
};

export default ProgramsCalendar;
