import React, { useState } from 'react';
import { Loader2, Save, Trash2 } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { Program } from '../types';

interface ProgramEditorProps {
  program: Partial<Program>;
  onClose: () => void;
  onSaved: () => void;
}

const inputClass = 'w-full border border-slate-200 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 rounded-xl px-4 py-3 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none text-slate-700';
const labelClass = 'block text-sm font-bold text-slate-700 dark:text-slate-200 mb-1';

const ProgramEditor: React.FC<ProgramEditorProps> = ({ program, onClose, onSaved }) => {
  const [draft, setDraft] = useState<Partial<Program>>(program);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const run = async (action: () => PromiseLike<{ error: { message: string } | null }>) => {
    setBusy(true);
    setProblem('');
    const { error } = await action();
    setBusy(false);
    if (error) {
      setProblem(`That did not work: ${error.message}`);
      return;
    }
    onSaved();
    onClose();
  };

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const values = {
      date: draft.date,
      activity_description: draft.activity_description?.trim(),
      venue: draft.venue?.trim() || null,
      lead: draft.lead?.trim() || null,
    };
    if (!values.date || !values.activity_description) {
      setProblem('Please enter a date and a description.');
      return;
    }
    void run(() => (draft.id
      ? supabase.from('church_programs').update(values).eq('id', draft.id)
      : supabase.from('church_programs').insert([values])));
  };

  const remove = () => {
    if (!window.confirm('Delete this program?')) return;
    void run(() => supabase.from('church_programs').delete().eq('id', draft.id));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <form onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="program-editor-title"
        className="bg-white dark:bg-slate-800 p-6 md:p-8 rounded-3xl shadow-2xl w-full max-w-lg overflow-y-auto max-h-[90vh] border border-slate-100 dark:border-slate-700">
        <h3 id="program-editor-title" className="text-2xl font-bold text-slate-800 dark:text-white mb-6">
          {draft.id ? 'Edit program' : 'New program'}
        </h3>
        <div className="space-y-5">
          <div>
            <label htmlFor="program-date" className={labelClass}>Date</label>
            <input id="program-date" type="date" required className={inputClass} value={draft.date?.slice(0, 10) || ''}
              onChange={e => setDraft({ ...draft, date: e.target.value })} />
          </div>
          <div>
            <label htmlFor="program-activity" className={labelClass}>Program</label>
            <textarea id="program-activity" rows={3} required className={`${inputClass} resize-none`}
              placeholder="e.g. Women's Fellowship anniversary" value={draft.activity_description || ''}
              onChange={e => setDraft({ ...draft, activity_description: e.target.value })} />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="program-venue" className={labelClass}>Venue</label>
              <input id="program-venue" className={inputClass} value={draft.venue || ''}
                onChange={e => setDraft({ ...draft, venue: e.target.value })} />
            </div>
            <div>
              <label htmlFor="program-lead" className={labelClass}>Leader</label>
              <input id="program-lead" className={inputClass} value={draft.lead || ''}
                onChange={e => setDraft({ ...draft, lead: e.target.value })} />
            </div>
          </div>
        </div>
        {problem && <p role="alert" className="mt-4 text-sm text-red-600">{problem}</p>}
        <div className="mt-8 flex items-center gap-3">
          {draft.id && (
            <button type="button" onClick={remove} disabled={busy} aria-label="Delete program"
              className="p-3 text-red-600 hover:bg-red-50 dark:hover:bg-red-950 rounded-xl"><Trash2 className="w-5 h-5" /></button>
          )}
          <button type="button" onClick={onClose}
            className="ml-auto px-5 py-3 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl font-bold">Cancel</button>
          <button type="submit" disabled={busy}
            className="px-6 py-3 bg-blue-600 text-white hover:bg-blue-700 rounded-xl font-bold flex items-center gap-2 disabled:opacity-60">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
          </button>
        </div>
      </form>
    </div>
  );
};

export default ProgramEditor;
