import React, { Suspense, lazy, useEffect, useState } from 'react';
import { HashRouter, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { Loader2, WifiOff } from 'lucide-react';
import { getOfflineStatus } from '../services/offlineLibrary';
import { canReachServer } from '../utils/connection';

const Hymnal = lazy(() => import('./Hymnal'));
const SongCanvas = lazy(() => import('./SongCanvas'));
const StandingOrders = lazy(() => import('./StandingOrders'));

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `flex-1 sm:flex-none text-center whitespace-nowrap px-2 sm:px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
    isActive ? 'bg-white text-slate-900' : 'text-slate-200 hover:bg-white/10'
  }`;

/** Shown when the app starts with no internet: only the hymns and constitution saved on this device. */
const OfflineApp: React.FC = () => {
  const [hasLibrary, setHasLibrary] = useState<boolean | null>(null);
  const [isBackOnline, setIsBackOnline] = useState(false);
  const [checking, setChecking] = useState(false);
  const [stillOffline, setStillOffline] = useState(false);

  useEffect(() => {
    getOfflineStatus().then((status) => setHasLibrary(Boolean(status)));

    // Only offer to reconnect: reloading by itself could close a hymn in the middle of a service.
    const handleOnline = () => canReachServer().then(setIsBackOnline);
    const handleOffline = () => setIsBackOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const reconnect = async () => {
    setChecking(true);
    setStillOffline(false);
    if (await canReachServer()) {
      window.location.reload();
      return;
    }
    setChecking(false);
    setStillOffline(true);
  };

  return (
    <HashRouter>
      <div className="h-screen flex flex-col bg-gray-50 dark:bg-slate-900">
        <header className="shrink-0 bg-slate-900 text-white px-4 py-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p role="status" className="flex items-center gap-2 text-sm">
              <WifiOff className="w-4 h-4 shrink-0" />
              {isBackOnline ? 'You are back online.' : stillOffline ? 'Still no internet.' : 'No internet connection.'}
            </p>
            <button
              onClick={reconnect}
              disabled={checking}
              className="shrink-0 inline-flex items-center gap-2 min-h-11 px-4 rounded-lg bg-indigo-600 text-sm font-semibold hover:bg-indigo-500 disabled:opacity-60"
            >
              {checking && <Loader2 className="w-4 h-4 animate-spin" />}
              {isBackOnline ? 'Open full app' : 'Try again'}
            </button>
          </div>
          {hasLibrary && (
            <nav className="flex gap-2">
              <NavLink to="/hymnal" className={tabClass}>Hymns</NavLink>
              <NavLink to="/song-canvas" className={tabClass}>Side by side</NavLink>
              <NavLink to="/standing-orders" className={tabClass}>Constitution</NavLink>
            </nav>
          )}
        </header>
        <main className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
          {hasLibrary === false && (
            <p className="max-w-md mx-auto mt-16 text-center text-gray-700 dark:text-slate-200">
              Hymns and the constitution are not saved on this device yet. Open the app once with internet and they will
              be here next time.
            </p>
          )}
          {hasLibrary && (
            <Suspense fallback={<Loader2 className="w-8 h-8 mx-auto mt-16 animate-spin text-indigo-600" />}>
              <Routes>
                <Route path="/hymnal" element={<Hymnal />} />
                <Route path="/song-canvas" element={<SongCanvas />} />
                <Route path="/standing-orders" element={<StandingOrders />} />
                <Route path="*" element={<Navigate to="/hymnal" replace />} />
              </Routes>
            </Suspense>
          )}
        </main>
      </div>
    </HashRouter>
  );
};

export default OfflineApp;
