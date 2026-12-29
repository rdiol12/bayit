/**
 * The new start for a running shift, from the hour and minute the worker
 * picked on the timer's long press. A running shift can't start in the
 * future, so a time later than now means yesterday (a night shift).
 */
export function resolveClockStart(picked, now = new Date()) {
  if (!(picked instanceof Date) || isNaN(picked.getTime())) return null;
  const at = new Date(now);
  at.setHours(picked.getHours(), picked.getMinutes(), 0, 0);
  if (at.getTime() > now.getTime()) at.setDate(at.getDate() - 1);
  return at;
}
