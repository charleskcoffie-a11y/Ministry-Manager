import { useEffect, useState } from 'react';
import type { Reminder } from '../types';
import { loadActiveReminders, REMINDERS_CHANGED } from '../services/reminderService';
import { reminderTiming } from '../utils/reminderSchedule';

export interface DueReminder {
  reminder: Reminder;
  due: Date;
}

const RELOAD_MS = 5 * 60_000;
const CHECK_MS = 30_000;

/** Reminders whose time has come, most recent first. Rechecked while the app is open. */
export const useDueReminders = (): DueReminder[] => {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let current = true;
    const load = async () => {
      const loaded = await loadActiveReminders();
      if (!current) return;
      if (loaded) setReminders(loaded);
      setNow(new Date());
    };
    const onVisible = () => { if (document.visibilityState === 'visible') void load(); };
    void load();
    const reload = window.setInterval(load, RELOAD_MS);
    const check = window.setInterval(() => setNow(new Date()), CHECK_MS);
    window.addEventListener(REMINDERS_CHANGED, load);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      current = false;
      window.clearInterval(reload);
      window.clearInterval(check);
      window.removeEventListener(REMINDERS_CHANGED, load);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return reminders
    .flatMap(reminder => {
      const { due } = reminderTiming(reminder, now);
      return due ? [{ reminder, due }] : [];
    })
    .sort((a, b) => b.due.getTime() - a.due.getTime());
};
