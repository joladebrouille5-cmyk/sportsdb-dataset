/** How television writes the time of a match of two halves of 45 minutes. */
const FULL = 90;

/** « 23’ », and « 90+2’ » in stoppage time. */
export const minuteLabel = (min: number): string => (min > FULL ? `${FULL}+${min - FULL}’` : `${min}’`);

/** The clock at a moment, with its seconds; it stops at 90:00, and the minutes added are counted apart. */
export function clockFace(minute: number): { time: string; added: number } {
  const at = Math.min(minute, FULL);
  const whole = Math.floor(at);
  const seconds = Math.floor((at - whole) * 60);
  return {
    time: `${String(whole).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`,
    added: minute > FULL ? Math.floor(minute - FULL) + 1 : 0,
  };
}
