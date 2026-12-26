import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Check, Loader2 } from 'lucide-react';
import { useDueReminders } from '../hooks/useDueReminders';
import { markReminderDone } from '../services/reminderService';
import type { Reminder } from '../types';

const SHOWN = 5;

/** Home page list of reminders whose time has come. Hidden when there are none. */
const DueReminders: React.FC = () => {
  const dueReminders = useDueReminders();
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  if (!dueReminders.length) return null;

  const markDone = async (reminder: Reminder) => {
    setSavingId(reminder.id);
    setError(await markReminderDone(reminder) ?? '');
    setSavingId(null);
  };

  return (
    <section aria-labelledby="due-reminders-heading">
      <h2 id="due-reminders-heading" className="text-2xl md:text-4xl font-black text-gray-900 mb-4 md:mb-6 px-1 md:px-2 flex items-center gap-3 md:gap-4">
        <div className="p-2 bg-gradient-to-br from-indigo-500 to-purple-500 rounded-xl shadow-lg">
          <Bell className="w-6 h-6 md:w-8 md:h-8 text-white" />
        </div>
        Reminders Due
      </h2>
      <div className="bg-white/80 backdrop-blur-xl rounded-2xl shadow-xl border border-white/40 p-5 md:p-6 space-y-3">
        {dueReminders.slice(0, SHOWN).map(({ reminder, due }) => (
          <div key={reminder.id} className="flex items-center gap-3 p-3 rounded-xl bg-gray-50">
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-gray-800 text-sm">{reminder.title}</p>
              <p className="text-xs text-gray-500 mt-0.5">
                {due.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                {reminder.frequency !== 'One-time' && ` · ${reminder.frequency}`}
              </p>
            </div>
            <button
              onClick={() => markDone(reminder)}
              disabled={savingId !== null}
              aria-label={`Mark ${reminder.title} done`}
              className="shrink-0 flex items-center gap-1.5 px-3 py-2 bg-green-600 text-white text-xs font-semibold rounded-lg hover:bg-green-700 disabled:opacity-60"
            >
              {savingId === reminder.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Done
            </button>
          </div>
        ))}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <Link to="/reminders" className="block text-center pt-2 text-indigo-600 text-sm font-medium hover:text-indigo-800">
          {dueReminders.length > SHOWN ? `See all ${dueReminders.length} due reminders` : 'Open Reminders'}
        </Link>
      </div>
    </section>
  );
};

export default DueReminders;
