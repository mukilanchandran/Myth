// When a calendar event happens. An event is on its own date, or it repeats:
// `yearly: true` (birthdays) or `repeat: daily | weekdays | weekly | monthly | yearly`.
import dayjs from 'dayjs';

export const EVENT_REPEATS = { none: 'Does not repeat', daily: 'Every day', weekdays: 'Every weekday', weekly: 'Every week', monthly: 'Every month', yearly: 'Every year' };

const repeatOf = (e) => (e.yearly ? 'yearly' : e.repeat && e.repeat !== 'none' ? e.repeat : 'none');

/** Does event e happen on day d (a dayjs or 'YYYY-MM-DD')? */
export function occursOn(e, d) {
  const day = dayjs(d).startOf('day');
  const start = dayjs(e.date).startOf('day');
  const rep = repeatOf(e);
  if (rep === 'none') return day.isSame(start, 'day');
  if (day.isBefore(start, 'day') && rep !== 'yearly') return false;
  switch (rep) {
    case 'daily': return true;
    case 'weekdays': return day.day() !== 0 && day.day() !== 6;
    case 'weekly': return day.day() === start.day();
    case 'monthly': return day.date() === Math.min(start.date(), day.daysInMonth());
    case 'yearly': return day.format('MM-DD') === start.format('MM-DD');
    default: return false;
  }
}

/** The next day (from `from`, inclusive) the event happens, within `days`; null when none. */
export function nextOccurrence(e, from = dayjs(), days = 400) {
  const base = dayjs(from).startOf('day');
  if (repeatOf(e) === 'none') { const d = dayjs(e.date); return d.isBefore(base, 'day') ? null : d; }
  for (let i = 0; i <= days; i++) { const d = base.add(i, 'day'); if (occursOn(e, d)) return d; }
  return null;
}
