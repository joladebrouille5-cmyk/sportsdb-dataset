import { useEffect, useState } from "react";
import { msUntilNextDay } from "../../core/time";

/** The time, kept right enough for what depends on it: each second under the eyes, at midnight otherwise. */
export function useNow(eachSecond: boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const read = () => setNow(new Date());
    // A timer sleeps with the phone: the time is read again when the game comes back.
    document.addEventListener("visibilitychange", read);
    const timer = setTimeout(read, eachSecond ? 1000 - (Date.now() % 1000) + 5 : msUntilNextDay() + 50);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", read);
    };
  }, [now, eachSecond]);
  return now;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** « 05:12:08 » */
export function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}
