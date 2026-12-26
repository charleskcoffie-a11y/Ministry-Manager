import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowDown, ArrowUp, BookOpen, ChevronLeft, Copy, CopyPlus, ListOrdered, Loader2, MessageCircle, Music,
  Plus, Printer, Save, Scroll, Trash2,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import type { Sermon } from '../types';
import HymnInput from './HymnInput';
import ServiceSheet from './ServiceSheet';
import { formatDay, nextSunday } from '../utils/localDate';
import {
  SERVICE_ORDERS, applySermon, changeOrder, defaultOrderFor, findOrder, hasCommunion, newItem, orderItems,
  planToText, toggleCommunion, type ServiceItem, type ServiceItemKind, type ServicePlan,
} from '../utils/serviceOrders';
import { deleteServicePlan, loadServicePlans, saveServicePlan, servicePlanDraftKey } from '../utils/servicePlans';

const field = 'w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 outline-none';
const label = 'block text-sm font-semibold text-slate-600 dark:text-slate-300 mb-1';
const card = 'bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-5 md:p-6';
const heading = 'flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-white mb-4';
const action = 'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold disabled:opacity-60';
const plain = `${action} border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700`;
const iconButton = 'p-2 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30';

// Looking up a hymn on another page must not lose a half-written plan.
const readDraft = (key: string): ServicePlan | null => {
  try {
    return JSON.parse(sessionStorage.getItem(key) || 'null');
  } catch {
    return null;
  }
};

const blankPlan = (date: string, last?: ServicePlan): ServicePlan => {
  const order_id = defaultOrderFor(date);
  return {
    id: crypto.randomUUID(), service_date: date, service_time: order_id === 'watchnight' ? '' : last?.service_time || '10:00',
    church: last?.church || 'The Methodist Church Ghana', occasion: '', liturgist: '',
    preacher: last?.preacher || '', sermon_id: null, sermon_title: '', sermon_text: '',
    order_id, items: orderItems(order_id), notes: '',
  };
};

const ServicePlanner: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const [plans, setPlans] = useState<ServicePlan[]>([]);
  const [sermons, setSermons] = useState<Sermon[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [deviceOnly, setDeviceOnly] = useState(false);
  const [plan, setPlan] = useState<ServicePlan | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const draftKey = useRef('');
  const latestPlan = useRef(plan);
  latestPlan.current = plan;

  const load = async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const [result, key] = await Promise.all([loadServicePlans(), servicePlanDraftKey()]);
      draftKey.current = key;
      setPlans(result.plans);
      setDeviceOnly(result.deviceOnly);
      // Links from the programs calendar open one plan, or start one for a day.
      const wanted = result.plans.find(saved => saved.id === params.get('plan'));
      const date = params.get('date');
      const draft = readDraft(key);
      const sameService = draft && (wanted ? draft.id === wanted.id : !date || draft.service_date === date);
      if (draft && (sameService || window.confirm(
        `You have unsaved changes to the plan for ${formatDay(draft.service_date, { day: 'numeric', month: 'long' })}. Go back to it? Cancel discards them.`))) {
        setPlan(draft);
        setDirty(true);
        setNotice('Your unsaved changes were kept. Press Save when you are ready.');
      } else {
        sessionStorage.removeItem(key);
        if (wanted) setPlan(wanted);
        else if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) setPlan(blankPlan(date, result.plans[0]));
      }
      // The link has done its work. Left in place, Back would start the plan again.
      setParams({}, { replace: true });
    } catch (error) {
      console.error('Could not load service plans:', error);
      setLoadFailed(true);
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
    supabase.from('sermons').select('*').order('created_at', { ascending: false })
      .then(({ data }) => { if (data) setSermons(data as Sermon[]); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => {
    if (dirty && plan) sessionStorage.setItem(draftKey.current, JSON.stringify(plan));
  }, [dirty, plan]);

  const open = (next: ServicePlan, unsaved = false) => {
    setPlan(next);
    setDirty(unsaved);
    setNotice('');
  };

  const close = () => {
    if (dirty && !window.confirm('Leave without saving your changes?')) return;
    if (dirty) sessionStorage.removeItem(draftKey.current);
    setPlan(null);
    setDirty(false);
    setNotice('');
    setParams({}, { replace: true });
  };

  const edit = (changes: Partial<ServicePlan>) => {
    setPlan(current => current && { ...current, ...changes });
    setDirty(true);
    setNotice('');
  };

  const editItem = (id: string, changes: Partial<ServiceItem>) =>
    edit({ items: plan!.items.map(item => (item.id === id ? { ...item, ...changes } : item)) });

  const move = (index: number, step: number) => {
    const items = [...plan!.items];
    [items[index], items[index + step]] = [items[index + step], items[index]];
    edit({ items });
  };

  const withOrder = (order_id: string): Partial<ServicePlan> => {
    const items = changeOrder(plan!.items, plan!.order_id, order_id);
    // The new order may have places for the sermon's readings and hymns that the old one lacked.
    const sermon = sermons.find(saved => saved.id === plan!.sermon_id);
    return { order_id, items: sermon ? applySermon({ ...plan!, items }, sermon).items : items };
  };

  const changeDate = (service_date: string) => {
    if (!service_date) return;
    // Follow the date to its usual order (Watch-Night, Covenant Sunday) only while the order is still the usual one.
    const usual = defaultOrderFor(plan!.service_date);
    const next = defaultOrderFor(service_date);
    if (plan!.order_id === usual && next !== usual) {
      edit({ service_date, ...withOrder(next) });
    } else edit({ service_date });
  };

  const save = async () => {
    const snapshot = plan!;
    setSaving(true);
    try {
      setDeviceOnly(await saveServicePlan(snapshot));
      setPlans(current => [snapshot, ...current.filter(saved => saved.id !== snapshot.id)]
        .sort((a, b) => b.service_date.localeCompare(a.service_date)));
      // Anything typed while the save was running still needs saving.
      if (latestPlan.current === snapshot) {
        sessionStorage.removeItem(draftKey.current);
        setDirty(false);
        setNotice('Saved.');
      }
    } catch (error) {
      console.error('Could not save the service plan:', error);
      setNotice('The plan could not be saved. Check your internet connection and try again.');
    }
    setSaving(false);
  };

  const remove = async (saved: ServicePlan) => {
    if (!window.confirm(`Delete the plan for ${formatDay(saved.service_date, { day: 'numeric', month: 'long', year: 'numeric' })}?`)) return;
    try {
      await deleteServicePlan(saved.id);
      setPlans(current => current.filter(other => other.id !== saved.id));
    } catch {
      setNotice('The plan could not be deleted. Please try again.');
    }
  };

  const duplicate = (saved: ServicePlan) => open({
    ...saved, id: crypto.randomUUID(), service_date: nextSunday(), updated_at: undefined,
    items: saved.items.map(item => ({ ...item, id: crypto.randomUUID() })),
  }, true);

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(planToText(plan!));
      setNotice('Copied. You can paste it anywhere.');
    } catch {
      setNotice('Copying is blocked in this browser. Use Send on WhatsApp instead.');
    }
  };

  const deviceNotice = deviceOnly && (
    <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      Plans are saved on this device only for now. To keep them in your account, run <strong>sql/service_plans.sql</strong> once
      in Supabase. Plans saved here will move over by themselves.
    </p>
  );

  if (!plan) {
    return (
      <div className="max-w-4xl mx-auto pb-16 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Service Planner</h1>
            <p className="text-slate-500 dark:text-slate-400">Sermon, hymns, readings and order of service on one page.</p>
          </div>
          <button type="button" disabled={loading || loadFailed} onClick={() => open(blankPlan(nextSunday(), plans[0]))}
            className={`${action} bg-indigo-600 text-white hover:bg-indigo-700`}><Plus className="w-5 h-5" /> Plan a service</button>
        </div>
        {deviceNotice}
        {notice && <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{notice}</p>}
        {loading ? <Loader2 aria-label="Loading" className="w-8 h-8 animate-spin mx-auto text-indigo-600" />
          : loadFailed ? (
            <div role="alert" className={card}>
              <p className="text-slate-700 dark:text-slate-200 mb-3">Your saved plans could not be loaded.</p>
              <button type="button" onClick={() => void load()} className={plain}>Try again</button>
            </div>
          ) : plans.length === 0 ? (
            <div className={`${card} text-center py-12`}>
              <ListOrdered className="w-10 h-10 mx-auto text-slate-300 mb-3" />
              <p className="text-slate-600 dark:text-slate-300">No services planned yet.</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {plans.map(saved => (
                <li key={saved.id} className={`${card} flex items-center gap-2`}>
                  <button type="button" onClick={() => open(saved)} className="flex-1 min-w-0 text-left">
                    <span className="block text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                      {formatDay(saved.service_date, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}
                    </span>
                    <span className="block font-bold text-slate-800 dark:text-white">{saved.occasion || findOrder(saved.order_id).name}</span>
                    {saved.sermon_title && <span className="block text-sm text-slate-500 dark:text-slate-400">{saved.sermon_title}</span>}
                  </button>
                  <button type="button" onClick={() => duplicate(saved)} className={iconButton} aria-label="Copy to next Sunday" title="Copy to next Sunday"><CopyPlus className="w-5 h-5" /></button>
                  <button type="button" onClick={() => void remove(saved)} className={iconButton} aria-label="Delete plan" title="Delete plan"><Trash2 className="w-5 h-5" /></button>
                </li>
              ))}
            </ul>
          )}
      </div>
    );
  }

  const valueRows = (kind: ServiceItemKind) => plan.items.filter(item => item.kind === kind).map(item => (
    <div key={item.id}>
      <label htmlFor={`value-${item.id}`} className={label}>{item.label}</label>
      {kind === 'hymn'
        ? <HymnInput id={`value-${item.id}`} className={field} value={item.value} onChange={value => editItem(item.id, { value, fromSermon: false })} />
        : <input id={`value-${item.id}`} className={field} placeholder="e.g. Isaiah 40:1-11" value={item.value}
            onChange={e => editItem(item.id, { value: e.target.value, fromSermon: false })} />}
    </div>
  ));

  const order = findOrder(plan.order_id);
  return (
    <div className="max-w-4xl mx-auto pb-16 space-y-6">
      <ServiceSheet plan={plan} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={close} className={`${iconButton} inline-flex items-center gap-1 font-semibold mr-auto`}>
          <ChevronLeft className="w-5 h-5" /> All plans
        </button>
        <button type="button" onClick={() => window.print()} className={plain}><Printer className="w-4 h-4" /> Print</button>
        <a href={`https://wa.me/?text=${encodeURIComponent(planToText(plan))}`} target="_blank" rel="noopener noreferrer"
          className={`${action} bg-emerald-700 text-white hover:bg-emerald-800`}><MessageCircle className="w-4 h-4" /> Send on WhatsApp</a>
        <button type="button" onClick={() => void copyText()} className={plain} aria-label="Copy as text" title="Copy as text"><Copy className="w-4 h-4" /></button>
        <button type="button" onClick={() => void save()} disabled={saving} className={`${action} bg-indigo-600 text-white hover:bg-indigo-700`}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
        </button>
      </div>
      {notice && <p role="status" className="text-sm font-medium text-slate-700 dark:text-slate-200">{notice}</p>}
      {deviceNotice}

      <section className={card}>
        <div className="grid sm:grid-cols-2 gap-4">
          <div><label htmlFor="plan-date" className={label}>Date</label>
            <input id="plan-date" type="date" className={field} value={plan.service_date} onChange={e => changeDate(e.target.value)} /></div>
          <div><label htmlFor="plan-time" className={label}>Time</label>
            <input id="plan-time" type="time" className={field} value={plan.service_time} onChange={e => edit({ service_time: e.target.value })} /></div>
          <div><label htmlFor="plan-occasion" className={label}>Occasion</label>
            <input id="plan-occasion" className={field} placeholder="e.g. Covenant Sunday" value={plan.occasion} onChange={e => edit({ occasion: e.target.value })} /></div>
          <div><label htmlFor="plan-church" className={label}>Church</label>
            <input id="plan-church" className={field} value={plan.church} onChange={e => edit({ church: e.target.value })} /></div>
          <div><label htmlFor="plan-liturgist" className={label}>Liturgist</label>
            <input id="plan-liturgist" className={field} value={plan.liturgist} onChange={e => edit({ liturgist: e.target.value })} /></div>
          <div><label htmlFor="plan-preacher" className={label}>Preacher</label>
            <input id="plan-preacher" className={field} value={plan.preacher} onChange={e => edit({ preacher: e.target.value })} /></div>
          <div className="sm:col-span-2"><label htmlFor="plan-order" className={label}>Order from the Book of Worship</label>
            <select id="plan-order" className={field} value={plan.order_id}
              onChange={e => edit(withOrder(e.target.value))}>
              {SERVICE_ORDERS.map(option => <option key={option.id} value={option.id}>{option.name} (page {option.page})</option>)}
            </select></div>
        </div>
        {!['communion', 'covenant'].includes(plan.order_id) && (
          <label className="mt-4 flex items-center gap-3 text-slate-700 dark:text-slate-200">
            <input type="checkbox" className="w-5 h-5" checked={hasCommunion(plan.items)} onChange={() => edit({ items: toggleCommunion(plan.items) })} />
            Include Holy Communion (shorter order, page 40)
          </label>
        )}
      </section>

      <section className={card}>
        <h2 className={heading}><Scroll className="w-5 h-5 text-indigo-500" /> Sermon</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2"><label htmlFor="plan-sermon" className={label}>From Sermon Builder</label>
            <select id="plan-sermon" className={field} value={plan.sermon_id ?? ''}
              onChange={e => { edit(applySermon(plan, sermons.find(sermon => sermon.id === e.target.value) ?? null)); }}>
              <option value="">Not linked to a saved sermon</option>
              {plan.sermon_id && !sermons.some(sermon => sermon.id === plan.sermon_id) && <option value={plan.sermon_id}>{plan.sermon_title}</option>}
              {sermons.map(sermon => <option key={sermon.id} value={sermon.id}>{sermon.title}{sermon.main_scripture ? ` (${sermon.main_scripture})` : ''}</option>)}
            </select>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Fills in the text and any hymns you chose for that sermon.</p></div>
          <div><label htmlFor="plan-title" className={label}>Title</label>
            <input id="plan-title" className={field} value={plan.sermon_title} onChange={e => edit({ sermon_title: e.target.value })} /></div>
          <div><label htmlFor="plan-text" className={label}>Text</label>
            <input id="plan-text" className={field} value={plan.sermon_text} onChange={e => edit({ sermon_text: e.target.value })} /></div>
        </div>
      </section>

      <section className={card}>
        <h2 className={heading}><Music className="w-5 h-5 text-indigo-500" /> Hymns and canticles</h2>
        <div className="grid sm:grid-cols-2 gap-4">{valueRows('hymn')}</div>
      </section>

      <section className={card}>
        <h2 className={heading}><BookOpen className="w-5 h-5 text-indigo-500" /> Readings</h2>
        <div className="grid sm:grid-cols-2 gap-4">{valueRows('reading')}</div>
      </section>

      <section className={card}>
        <h2 className={heading}><ListOrdered className="w-5 h-5 text-indigo-500" /> Order of service</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">{order.name}. Rename, move or remove any part.</p>
        <ol className="divide-y divide-slate-100 dark:divide-slate-700">
          {plan.items.map((item, index) => (
            <li key={item.id} className="flex items-start gap-2 py-2">
              <span className="w-6 pt-2 text-right text-sm text-slate-400 shrink-0">{index + 1}</span>
              <div className="flex-1 min-w-0">
                <input aria-label={`Part ${index + 1} name`} value={item.label} onChange={e => editItem(item.id, { label: e.target.value })}
                  className="w-full px-2 py-1 rounded-lg bg-transparent font-medium text-slate-800 dark:text-slate-100 focus:bg-slate-50 dark:focus:bg-slate-900 outline-none focus:ring-2 focus:ring-indigo-500/30" />
                {item.kind === 'hymn' || item.kind === 'reading'
                  ? item.value && <p className="px-2 text-sm text-indigo-600 dark:text-indigo-300">{item.value}</p>
                  : <input aria-label={`Part ${index + 1} note`} placeholder="Add a name or note" value={item.value} onChange={e => editItem(item.id, { value: e.target.value })}
                      className="w-full px-2 py-1 rounded-lg bg-transparent text-sm text-slate-600 dark:text-slate-300 placeholder:text-slate-300 dark:placeholder:text-slate-600 outline-none focus:ring-2 focus:ring-indigo-500/30" />}
              </div>
              <div className="flex shrink-0">
                <button type="button" className={iconButton} disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Move ${item.label} up`}><ArrowUp className="w-4 h-4" /></button>
                <button type="button" className={iconButton} disabled={index === plan.items.length - 1} onClick={() => move(index, 1)} aria-label={`Move ${item.label} down`}><ArrowDown className="w-4 h-4" /></button>
                <button type="button" className={iconButton} onClick={() => edit({ items: plan.items.filter(other => other.id !== item.id) })} aria-label={`Remove ${item.label}`}><Trash2 className="w-4 h-4" /></button>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap gap-2">
          {([['item', 'Add part'], ['hymn', 'Add hymn'], ['reading', 'Add reading']] as const).map(([kind, text]) => (
            <button key={kind} type="button" className={plain} onClick={() => edit({ items: [...plan.items, newItem(kind)] })}><Plus className="w-4 h-4" /> {text}</button>
          ))}
        </div>
      </section>

      <section className={card}>
        <label htmlFor="plan-notes" className={label}>Notes to print at the bottom</label>
        <textarea id="plan-notes" rows={3} className={field} value={plan.notes} onChange={e => edit({ notes: e.target.value })} />
      </section>
    </div>
  );
};

export default ServicePlanner;
