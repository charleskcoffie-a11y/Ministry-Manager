import { useEffect, useRef, useState } from 'react';
import { generateDevotional } from '../services/geminiService';
import { DailyVersePlan, type DailyPlan } from '../utils/dailyVersePlan';
import type { DevotionStyle } from '../utils/devotionStyles';
import type { DevotionLibraryState } from './useDevotionLibrary';

export const comingWeek = (today: string): DailyPlan[] =>
  [1, 2, 3, 4, 5, 6, 7].map(n => DailyVersePlan.planForDate(DailyVersePlan.addDays(today, n))!);

/** Writes the coming week's devotions one at a time, skipping days already in the library. */
export function useWeekPreparation(library: DevotionLibraryState) {
  const [writing, setWriting] = useState<string | null>(null);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState('');
  const stopped = useRef(false);
  const running = useRef(false);
  useEffect(() => {
    stopped.current = false;
    return () => { stopped.current = true; };
  }, []);

  const start = async (days: DailyPlan[], style: DevotionStyle) => {
    if (running.current) return;
    running.current = true;
    stopped.current = false;
    setStopping(false);
    setError('');
    try {
      if (!await library.ready()) {
        setError('Your saved devotions could not be loaded, so nothing was written. Please try again.');
        return;
      }
      for (const day of days) {
        if (stopped.current) break;
        if (library.find(day.date, day.scripture, style)) continue;
        setWriting(day.date);
        const result = await generateDevotional({ ...day, style });
        if ('error' in result) {
          setError(`${result.error} The days already written are saved.`);
          break;
        }
        await library.save(result.devotion);
      }
    } catch (reason) {
      setError(`The devotion could not be saved. ${(reason as Error).message}`);
    } finally {
      running.current = false;
      setWriting(null);
      setStopping(false);
    }
  };

  const stop = () => {
    stopped.current = true;
    setStopping(true);
  };

  return { writing, stopping, error, start, stop };
}

export type WeekPreparation = ReturnType<typeof useWeekPreparation>;
