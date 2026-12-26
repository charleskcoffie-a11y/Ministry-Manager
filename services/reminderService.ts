import { supabase } from '../supabaseClient';
import type { Reminder } from '../types';

export const REMINDERS_CHANGED = 'remindersChanged';

export const announceReminderChange = () => window.dispatchEvent(new Event(REMINDERS_CHANGED));

export const loadActiveReminders = async (): Promise<Reminder[] | null> => {
  const { data, error } = await supabase
    .from('reminders').select('*').eq('is_active', true).order('start_date', { ascending: true });
  if (error) console.warn('Could not load reminders:', error);
  return error ? null : data as Reminder[];
};

/** One-time reminders are archived; repeating ones wait for their next date. Returns an error message, or null. */
export const markReminderDone = async (reminder: Reminder): Promise<string | null> => {
  const changes = reminder.frequency === 'One-time'
    ? { is_active: false }
    : { last_done_at: new Date().toISOString() };
  const { error } = await supabase.from('reminders').update(changes).eq('id', reminder.id);
  if (!error) {
    announceReminderChange();
    return null;
  }
  return error.code === 'PGRST204'
    ? 'Repeating reminders need the latest database update (sql/secure_profiles_and_pins.sql).'
    : 'Could not mark this reminder done. Please try again.';
};
