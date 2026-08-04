import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './src/index.css';

const RootApp: React.FC = () => {
  const [updateReady, setUpdateReady] = React.useState(false);
  const [updating, setUpdating] = React.useState(false);
  const updateServiceWorkerRef = React.useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  React.useEffect(() => {
    let intervalId: number | undefined;
    let visibilityHandler: (() => void) | undefined;

    const updateServiceWorker = registerSW({
      immediate: true,
      onNeedRefresh() {
        setUpdateReady(true);
      },
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;

        registration.update();

        visibilityHandler = () => {
          if (document.visibilityState === 'visible') {
            registration.update();
          }
        };

        document.addEventListener('visibilitychange', visibilityHandler);

        intervalId = window.setInterval(() => {
          registration.update();
        }, 60 * 1000);
      },
    });

    updateServiceWorkerRef.current = updateServiceWorker;

    return () => {
      if (visibilityHandler) {
        document.removeEventListener('visibilitychange', visibilityHandler);
      }
      if (intervalId) {
        window.clearInterval(intervalId);
      }
    };
  }, []);

  const applyUpdate = async () => {
    if (!updateServiceWorkerRef.current || updating) return;
    setUpdating(true);

    try {
      await updateServiceWorkerRef.current(true);
    } catch {
      window.location.reload();
    }
  };

  return (
    <>
      <App />
      {updateReady && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[9999] w-[min(92vw,460px)] rounded-2xl border border-indigo-300/50 bg-white/95 dark:bg-slate-900/95 shadow-2xl backdrop-blur-md px-4 py-3">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">New version available</p>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">Tap refresh to update this app now.</p>
          <div className="mt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setUpdateReady(false)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300/70 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Later
            </button>
            <button
              type="button"
              onClick={applyUpdate}
              disabled={updating}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {updating ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <RootApp />
  </React.StrictMode>
);