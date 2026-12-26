import { supabase } from '../supabaseClient';
import type { ServicePlan } from './serviceOrders';

// The table is created by sql/service_plans.sql. Until that has been run, plans are kept in this
// browser, and they move to the database the first time the table answers.
const TABLE = 'service_plans';

const isMissingTable = (error: { code?: string } | null) => error?.code === 'PGRST205' || error?.code === '42P01';

const currentUserId = async () => (await supabase.auth.getSession()).data.session?.user.id ?? 'local';

const storageKey = async () => `ministryManager.servicePlans.${await currentUserId()}`;

/** Where this user's unsaved plan is kept, so that nobody else signing in on this browser sees it. */
export const servicePlanDraftKey = async () => `ministryManager.servicePlanDraft.${await currentUserId()}`;

const readLocal = (key: string): ServicePlan[] => {
  try {
    return JSON.parse(localStorage.getItem(key) || '[]');
  } catch {
    return [];
  }
};

const toRow = (plan: ServicePlan) => {
  const { id, service_date, updated_at, ...details } = plan;
  return { id, service_date, title: plan.occasion || plan.sermon_title || 'Church service', details, updated_at: updated_at ?? new Date().toISOString() };
};

const fromRow = (row: any): ServicePlan =>
  ({ ...row.details, id: row.id, service_date: row.service_date, updated_at: row.updated_at });

const byDate = (plans: ServicePlan[]) => [...plans].sort((a, b) => b.service_date.localeCompare(a.service_date));

export const loadServicePlans = async (): Promise<{ plans: ServicePlan[]; deviceOnly: boolean }> => {
  const key = await storageKey();
  const local = readLocal(key);
  const { data, error } = await supabase.from(TABLE).select('id, service_date, details, updated_at');
  if (isMissingTable(error)) return { plans: byDate(local), deviceOnly: true };
  if (error) throw error;

  const plans = (data ?? []).map(fromRow);
  if (!local.length) return { plans: byDate(plans), deviceOnly: false };

  const { error: moveError } = await supabase.from(TABLE).upsert(local.map(toRow));
  if (moveError) throw moveError;
  localStorage.removeItem(key);
  const moved = new Set(local.map(plan => plan.id));
  return { plans: byDate([...plans.filter(plan => !moved.has(plan.id)), ...local]), deviceOnly: false };
};

/** Resolves to true when the plan could only be kept in this browser. */
export const saveServicePlan = async (plan: ServicePlan): Promise<boolean> => {
  const saved = { ...plan, updated_at: new Date().toISOString() };
  const { error } = await supabase.from(TABLE).upsert(toRow(saved));
  if (!error) return false;
  if (!isMissingTable(error)) throw error;
  const key = await storageKey();
  localStorage.setItem(key, JSON.stringify([saved, ...readLocal(key).filter(other => other.id !== plan.id)]));
  return true;
};

export const deleteServicePlan = async (id: string): Promise<void> => {
  const { error } = await supabase.from(TABLE).delete().eq('id', id);
  if (error && !isMissingTable(error)) throw error;
  const key = await storageKey();
  localStorage.setItem(key, JSON.stringify(readLocal(key).filter(plan => plan.id !== id)));
};
