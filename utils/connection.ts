import { DEFAULT_SUPABASE_URL } from '../config/supabaseDefaults.js';

const PROBE_TIMEOUT_MS = 8000;

let startedOffline = false;

/** Records that the app opened without reaching the server, until the full app opens. */
export const setAppStartedOffline = (value: boolean) => {
  startedOffline = value;
};

/** True when pages should go straight to their saved copy instead of waiting for requests to fail. */
export const shouldUseSavedCopy = () => startedOffline || !navigator.onLine;

/** True for errors that mean the request never reached the server, as worded by each browser. */
export const isConnectionError = (error: unknown) => {
  if (!navigator.onLine) return true;
  const message = String((error as { message?: string } | null)?.message ?? error ?? '');
  return /failed to fetch|load failed|networkerror|network request failed|fetch failed/i.test(message);
};

/** Checks that the server answers, because a phone can report "online" with no working internet. */
export const canReachServer = async () => {
  if (!navigator.onLine) return false;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const url = import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
    // Any answer will do, so don't let CORS rules hide one.
    await fetch(`${url}/auth/v1/health`, { mode: 'no-cors', cache: 'no-store', signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
};
