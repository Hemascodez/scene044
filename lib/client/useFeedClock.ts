"use client";

import { useEffect, useState } from 'react';

/** Refresh at the next start, each minute, and when returning to a background tab. */
export function useFeedClock(events: readonly { startAt: string | null }[], initialNow?: string): Date {
  const [now, setNow] = useState(() => new Date(initialNow ?? Date.now()));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      const current = Date.now();
      setNow(new Date(current));
      const next = events.reduce((soonest, event) => {
        const start = event.startAt ? Date.parse(event.startAt) : NaN;
        return start > current ? Math.min(soonest, start) : soonest;
      }, current + 60_000);
      timer = setTimeout(refresh, Math.max(1, next - current));
    };
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [events]);
  return now;
}
