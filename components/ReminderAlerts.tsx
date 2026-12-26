import React, { useEffect } from 'react';
import { useDueReminders } from '../hooks/useDueReminders';
import { notify } from '../utils/notifications';
import { publicTitle } from '../utils/reminderCalendar';

const SHOWN_KEY = 'reminder-alerts-shown';
const RECENT_MS = 24 * 60 * 60 * 1000;

const readShown = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(SHOWN_KEY) || '{}');
  } catch {
    return {};
  }
};

/** Alerts once for each reminder that comes due while the app is open, or came due in the last day. */
const ReminderAlerts: React.FC = () => {
  const dueReminders = useDueReminders();

  useEffect(() => {
    if (localStorage.getItem('notifications_enabled') === 'false') return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const shown = readShown();
    for (const { reminder, due } of dueReminders) {
      const time = due.getTime();
      if (shown[reminder.id] === time || Date.now() - time > RECENT_MS) continue;
      shown[reminder.id] = time;
      void notify(publicTitle(reminder), {
        body: `Due ${due.toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`,
        tag: `reminder-${reminder.id}`,
        path: '/reminders',
      });
    }
    localStorage.setItem(SHOWN_KEY, JSON.stringify(shown));
  }, [dueReminders]);

  return null;
};

export default ReminderAlerts;
