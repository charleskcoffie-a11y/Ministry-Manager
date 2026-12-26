import { supabase } from '../supabaseClient';

// PINs are hashed and checked in the database (sql/secure_profiles_and_pins.sql).
// Until that script has been run, these fall back to the old user_profiles.pin column.

export interface PinResult {
  ok: boolean;
  /** What to tell the person when ok is false. */
  message: string;
}

const OK: PinResult = { ok: true, message: '' };
const WRONG: PinResult = { ok: false, message: 'Incorrect PIN' };
const UNREACHABLE: PinResult = { ok: false, message: 'Could not check the PIN. Check your connection.' };

const toResult = (outcome: unknown): PinResult => {
  if (outcome === 'ok') return OK;
  if (outcome === 'locked') return { ok: false, message: 'Too many tries. Wait 5 minutes.' };
  if (outcome === 'unset') return { ok: false, message: 'No PIN is set. Reopen the app to create one.' };
  if (outcome === 'wrong') return WRONG;
  return UNREACHABLE;
};

const functionMissing = (error: { code?: string } | null) => error?.code === 'PGRST202';

const currentUserId = async (): Promise<string | null> =>
  (await supabase.auth.getSession()).data.session?.user.id ?? null;

const readLegacyPin = async (userId: string): Promise<string | null> => {
  const { data, error } = await supabase.from('user_profiles').select('pin').eq('id', userId).single();
  if (error) throw new Error(error.message);
  return data.pin || null;
};

/** Length of the signed-in person's PIN, or null when none is set. Throws if it cannot be read. */
export const getPinLength = async (): Promise<number | null> => {
  const { data, error } = await supabase.rpc('my_pin_length');
  if (!error) return data ?? null;
  if (!functionMissing(error)) throw new Error(error.message);
  const userId = await currentUserId();
  if (!userId) throw new Error('Not signed in.');
  return (await readLegacyPin(userId))?.length ?? null;
};

export const checkPin = async (pin: string): Promise<PinResult> => {
  try {
    const { data, error } = await supabase.rpc('check_my_pin', { entered_pin: pin });
    if (!error) return toResult(data);
    if (!functionMissing(error)) return UNREACHABLE;
    const userId = await currentUserId();
    const stored = userId && await readLegacyPin(userId);
    return stored ? (stored === pin ? OK : WRONG) : toResult('unset');
  } catch {
    return UNREACHABLE;
  }
};

/** Sets a first PIN, or replaces the existing one when currentPin is right. */
export const savePin = async (newPin: string, currentPin?: string): Promise<PinResult> => {
  const failed: PinResult = { ok: false, message: 'Could not save the PIN. Please try again.' };
  try {
    const { data, error } = await supabase.rpc('set_my_pin', {
      new_pin: newPin, current_pin: currentPin ?? null,
    });
    if (!error) return toResult(data);
    if (!functionMissing(error)) return failed;
    const userId = await currentUserId();
    if (!userId) return failed;
    const stored = await readLegacyPin(userId);
    if (stored && stored !== currentPin) return WRONG;
    const { error: saveError } = await supabase
      .from('user_profiles').update({ pin: newPin }).eq('id', userId);
    return saveError ? failed : OK;
  } catch {
    return failed;
  }
};

/** Admin only: clears someone's PIN so they create a new one. Returns an error message, or null. */
export const resetPinFor = async (userId: string): Promise<string | null> => {
  const { error } = await supabase.rpc('admin_reset_pin', { target_user: userId });
  if (!functionMissing(error)) return error?.message ?? null;
  const { error: legacyError } = await supabase
    .from('user_profiles').update({ pin: null }).eq('id', userId);
  return legacyError?.message ?? null;
};
