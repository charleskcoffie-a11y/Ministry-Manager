import React, { useState } from 'react';
import type { DevotionalResponse } from '../services/geminiService';

interface Props {
  devotion: DevotionalResponse;
  onSave: (devotion: DevotionalResponse) => Promise<void>;
  onCancel: () => void;
}

type Field = 'title' | 'content' | 'reflectionQuestion' | 'prayer' | 'cardReflection';

export default function DevotionEditor({ devotion, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState(devotion);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const required: Field[] = ['title', 'content', 'reflectionQuestion', 'prayer'];

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (required.some(field => !draft[field]?.trim())) {
      setError('Please fill in the title, devotion, reflection and prayer.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(draft);
    } catch (reason) {
      setError(`Your changes could not be saved. ${(reason as Error).message}`);
      setSaving(false);
    }
  };

  const field = (name: Field, label: string, rows: number) => (
    <label className="block text-sm font-semibold text-gray-700">
      {label}
      <textarea rows={rows} value={draft[name] || ''} disabled={saving}
        onChange={event => setDraft({ ...draft, [name]: event.target.value })}
        className="mt-1 block w-full rounded-lg border border-gray-300 bg-white p-3 text-base font-normal leading-relaxed text-gray-900" />
    </label>
  );

  return (
    <form onSubmit={submit} className="space-y-5 rounded-2xl border border-gray-100 bg-white p-6 shadow-xl md:p-10">
      <h2 className="text-2xl font-bold text-gray-800">Edit devotion</h2>
      <p className="text-gray-600">{devotion.scripture}</p>
      {field('title', 'Title', 1)}
      {field('content', 'Devotion', 12)}
      {(devotion.style?.length === 'long' || devotion.cardReflection) && field('cardReflection', 'Shorter version for the share card', 5)}
      {field('reflectionQuestion', 'Reflection question', 2)}
      {field('prayer', 'Prayer', 3)}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-3">
        <button type="button" onClick={onCancel} disabled={saving}
          className="rounded-lg border border-gray-300 px-5 py-3 font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
        <button type="submit" disabled={saving}
          className="rounded-lg bg-gray-900 px-5 py-3 font-medium text-white hover:bg-black disabled:opacity-60">
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </form>
  );
}
