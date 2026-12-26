import React, { useEffect, useState } from 'react';
import { CheckCircle2, CloudDownload, Loader2, Save, WifiOff } from 'lucide-react';
import { createBackup, type Backup } from '../services/backupService';
import { getOfflineStatus, saveOfflineLibrary, type OfflineLibraryStatus } from '../services/offlineLibrary';
import { checkPin } from '../services/pinService';
import { isConnectionError } from '../utils/connection';

const describeError = (error: unknown) =>
  isConnectionError(error)
    ? 'No internet connection. Connect and try again.'
    : (error as { message?: string } | null)?.message || 'Something went wrong. Please try again.';

const cardClass = 'rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 sm:p-6 space-y-4';
const buttonClass =
  'inline-flex items-center justify-center gap-2 min-h-11 px-5 py-2.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-60 transition-colors';

const saveFile = async (file: File) => {
  // Apps opened from an iPhone's home screen can't download, but can hand the file to the share sheet.
  const isInstalledOnApple = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (isInstalledOnApple && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if ((error as Error).name === 'AbortError') return false;
      throw error;
    }
  }

  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
};

const OfflineCard: React.FC = () => {
  const [status, setStatus] = useState<OfflineLibraryStatus | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getOfflineStatus().then(setStatus);
  }, []);

  const update = async () => {
    setSaving(true);
    setError('');
    try {
      setStatus(await saveOfflineLibrary());
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={cardClass}>
      <h2 className="flex items-center gap-2 text-lg font-bold text-gray-800 dark:text-white">
        <WifiOff className="w-5 h-5 text-indigo-600 dark:text-indigo-400" /> Use without internet
      </h2>
      <p className="text-gray-600 dark:text-slate-300">
        Hymns, canticles and the constitution are saved on this device and refreshed about once a day.
        With no internet, the app opens them without a PIN, along with your constitution notes and favourites.
        Your diary, sermons, counseling notes and other records are not saved here.
      </p>
      {status && (
        <p className="flex items-start gap-2 text-gray-800 dark:text-slate-100">
          <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0 text-green-600 dark:text-green-400" />
          <span>
            {status.songCount.toLocaleString()} songs{status.hasConstitution ? ' and the constitution' : ''} saved on{' '}
            {new Date(status.savedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}.
            {!status.hasConstitution && ' No constitution has been uploaded yet.'}
          </span>
        </p>
      )}
      {status === null && <p className="text-gray-800 dark:text-slate-100">Nothing is saved on this device yet.</p>}
      {error && <p role="alert" className="text-red-700 dark:text-red-400">{error}</p>}
      <button onClick={update} disabled={saving} className={buttonClass}>
        {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <CloudDownload className="w-5 h-5" />}
        {saving ? 'Saving...' : status ? 'Update now' : 'Save on this device'}
      </button>
    </section>
  );
};

const BackupCard: React.FC = () => {
  const [includeCounseling, setIncludeCounseling] = useState(false);
  const [pin, setPin] = useState('');
  const [preparing, setPreparing] = useState(false);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const prepare = async (event: React.FormEvent) => {
    event.preventDefault();
    setPreparing(true);
    setError('');
    try {
      if (includeCounseling) {
        const result = await checkPin(pin.trim());
        setPin('');
        if (!result.ok) {
          setError(result.message);
          return;
        }
      }
      setBackup(await createBackup(includeCounseling));
      setSaved(false);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setPreparing(false);
    }
  };

  const save = async () => {
    if (!backup) return;
    setError('');
    try {
      if (await saveFile(backup.file)) setSaved(true);
    } catch (err) {
      setError(describeError(err));
    }
  };

  return (
    <section className={cardClass}>
      <h2 className="flex items-center gap-2 text-lg font-bold text-gray-800 dark:text-white">
        <Save className="w-5 h-5 text-indigo-600 dark:text-indigo-400" /> Back up your records
      </h2>
      <p className="text-gray-600 dark:text-slate-300">
        Saves your sermons, notes, diary, meetings, tasks, programs and other records in one file that opens in any
        web browser. Anyone who has the file can read it, so keep it somewhere private.
      </p>

      {backup ? (
        <>
          <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-gray-800 dark:text-slate-100">
            {backup.counts.map(({ label, count }) => (
              <li key={label} className="flex justify-between gap-4">
                <span>{label}</span>
                <span className="tabular-nums">{count.toLocaleString()}</span>
              </li>
            ))}
          </ul>
          {backup.counts.length === 0 && <p className="text-gray-800 dark:text-slate-100">You have no records to back up yet.</p>}
          {error && <p role="alert" className="text-red-700 dark:text-red-400">{error}</p>}
          {saved && <p role="status" className="text-green-700 dark:text-green-400">Saved as {backup.file.name}.</p>}
          <div className="flex flex-wrap gap-3">
            {backup.counts.length > 0 && (
              <button onClick={save} className={buttonClass}>
                <Save className="w-5 h-5" /> Save file
              </button>
            )}
            <button
              onClick={() => setBackup(null)}
              className="min-h-11 px-5 py-2.5 rounded-lg border border-gray-300 dark:border-slate-600 font-semibold text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-700"
            >
              Start again
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={prepare} className="space-y-4">
          <label className="flex items-start gap-3 text-gray-800 dark:text-slate-100">
            <input
              type="checkbox"
              checked={includeCounseling}
              onChange={(event) => {
                setIncludeCounseling(event.target.checked);
                setPin('');
                setError('');
              }}
              className="mt-1 w-5 h-5 shrink-0"
            />
            <span>
              Include counseling notes and counseling follow-ups
              <span className="block text-sm text-gray-500 dark:text-slate-400">Needs your PIN. They are left out unless you tick this.</span>
            </span>
          </label>
          {includeCounseling && (
            <label className="block text-sm font-semibold text-gray-700 dark:text-slate-200">
              Your PIN
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                required
                value={pin}
                onChange={(event) => setPin(event.target.value)}
                className="block mt-1 w-40 px-3 py-2.5 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-gray-900 dark:text-white"
              />
            </label>
          )}
          {error && <p role="alert" className="text-red-700 dark:text-red-400">{error}</p>}
          <button type="submit" disabled={preparing} className={buttonClass}>
            {preparing && <Loader2 className="w-5 h-5 animate-spin" />}
            {preparing ? 'Collecting your records...' : 'Prepare backup'}
          </button>
        </form>
      )}
    </section>
  );
};

const BackupOffline: React.FC = () => (
  <div className="max-w-3xl mx-auto space-y-6 pb-12">
    <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 dark:text-white">Backup and offline use</h1>
    <BackupCard />
    <OfflineCard />
  </div>
);

export default BackupOffline;
