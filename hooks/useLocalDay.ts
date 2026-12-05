import { useEffect, useState } from 'react';
import { DailyVersePlan } from '../utils/dailyVersePlan';

export function useLocalDay(): string {
  const [day, setDay] = useState(() => DailyVersePlan.localDateKey());

  useEffect(() => {
    let timer: number;
    const refresh = () => {
      const now = new Date();
      setDay(DailyVersePlan.localDateKey(now));
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, midnight.getTime() - now.getTime());
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  return day;
}
