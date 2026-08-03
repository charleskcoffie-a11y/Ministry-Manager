import React, { useState } from 'react';
import { supabase } from '../supabaseClient';
import { MessageSquarePlus, Bug, Sparkles, MessageCircle, CheckCircle2, Loader2, ChevronDown } from 'lucide-react';

type Category = 'Bug' | 'Feature Request' | 'General';

const CATEGORIES: { value: Category; label: string; icon: React.ReactNode; color: string }[] = [
  { value: 'Bug', label: 'Bug / Something broken', icon: <Bug className="w-4 h-4" />, color: 'text-red-500 bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800' },
  { value: 'Feature Request', label: 'Feature Request / Nice to have', icon: <Sparkles className="w-4 h-4" />, color: 'text-indigo-500 bg-indigo-50 dark:bg-indigo-900/20 border-indigo-200 dark:border-indigo-800' },
  { value: 'General', label: 'General Feedback', icon: <MessageCircle className="w-4 h-4" />, color: 'text-gray-500 bg-gray-50 dark:bg-slate-800 border-gray-200 dark:border-slate-600' },
];

const Feedback: React.FC = () => {
  const [category, setCategory] = useState<Category>('General');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) return;

    setSubmitting(true);
    setError('');

    const { data: { user } } = await supabase.auth.getUser();

    const { error: dbError } = await supabase.from('feedback').insert({
      user_id: user?.id ?? null,
      email: user?.email ?? null,
      category,
      subject: subject.trim(),
      description: description.trim(),
    });

    setSubmitting(false);

    if (dbError) {
      setError('Failed to send feedback. Please try again.');
      return;
    }

    setSubmitted(true);
  };

  const handleAnother = () => {
    setSubmitted(false);
    setSubject('');
    setDescription('');
    setCategory('General');
  };

  if (submitted) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="w-20 h-20 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center mx-auto mb-6">
          <CheckCircle2 className="w-10 h-10 text-green-600 dark:text-green-400" />
        </div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Thank you!</h2>
        <p className="text-gray-500 dark:text-slate-400 mb-8">
          Your feedback has been received. The developer will review it and respond if needed.
        </p>
        <button
          onClick={handleAnother}
          className="px-6 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 transition-all"
        >
          Send Another
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
          <MessageSquarePlus className="w-7 h-7 text-indigo-500" />
          Send Feedback
        </h1>
        <p className="text-gray-500 dark:text-slate-400 text-sm mt-1">
          Report a bug, request a feature, or share any thoughts with the developer
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Category */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-3">
            What kind of feedback is this?
          </label>
          <div className="space-y-2">
            {CATEGORIES.map(cat => (
              <label
                key={cat.value}
                className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                  category === cat.value
                    ? cat.color + ' ring-2 ring-offset-1 ring-indigo-400'
                    : 'bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-600'
                }`}
              >
                <input
                  type="radio"
                  name="category"
                  value={cat.value}
                  checked={category === cat.value}
                  onChange={() => setCategory(cat.value)}
                  className="sr-only"
                />
                <span className={category === cat.value ? '' : 'text-gray-400'}>{cat.icon}</span>
                <span className="text-sm font-medium text-gray-700 dark:text-slate-300">{cat.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Subject */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-2">
            Subject <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            required
            value={subject}
            onChange={e => setSubject(e.target.value)}
            placeholder={
              category === 'Bug' ? 'e.g. Hymnal search not working' :
              category === 'Feature Request' ? 'e.g. Add PDF export for sermon notes' :
              'Brief summary of your feedback'
            }
            className="w-full px-4 py-2.5 border border-gray-200 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-800 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-400 text-sm"
          />
        </div>

        {/* Description */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-2">
            Description <span className="text-red-500">*</span>
          </label>
          <textarea
            required
            rows={5}
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder={
              category === 'Bug'
                ? 'Describe what happened, what you expected to happen, and steps to reproduce...'
                : category === 'Feature Request'
                ? 'Describe the feature you\'d like and why it would be useful...'
                : 'Share your thoughts...'
            }
            className="w-full px-4 py-2.5 border border-gray-200 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-800 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-400 text-sm resize-none"
          />
        </div>

        {error && (
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        )}

        <button
          type="submit"
          disabled={submitting || !subject.trim() || !description.trim()}
          className="w-full flex items-center justify-center gap-2 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageSquarePlus className="w-4 h-4" />}
          {submitting ? 'Sending...' : 'Send Feedback'}
        </button>
      </form>
    </div>
  );
};

export default Feedback;
