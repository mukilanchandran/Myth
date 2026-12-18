// Small helpers shared by the store slices.
import dayjs from 'dayjs';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
export const today = () => dayjs().format('YYYY-MM-DD');

// the next date of something that repeats: daily | weekdays | weekly | monthly | yearly
export const nextRepeatDate = (from, repeat) => {
  const base = from && dayjs(from).isAfter(dayjs(), 'day') ? dayjs(from) : dayjs();
  const step = { daily: [1, 'day'], weekly: [1, 'week'], monthly: [1, 'month'], yearly: [1, 'year'] }[repeat];
  if (repeat === 'weekdays') {
    let d = base.add(1, 'day');
    while (d.day() === 0 || d.day() === 6) d = d.add(1, 'day');
    return d.format('YYYY-MM-DD');
  }
  if (!step) return from ?? null;
  // keep the same weekday / day-of-month as the original date where there was one
  let d = from ? dayjs(from) : base;
  do d = d.add(step[0], step[1]); while (!d.isAfter(dayjs(), 'day'));
  return d.format('YYYY-MM-DD');
};

export const XP_TABLE = { task: 10, habit: 5, journal: 8, capture: 1, meeting: 6 };

// chat history lives for 3 days, then disappears on its own
const CHAT_TTL_MS = 3 * 24 * 60 * 60 * 1000;
export const pruneChatHistory = (history = []) => history.filter((h) => Date.now() - h.ts < CHAT_TTL_MS);

// today's plan lives for one day: once the day ends, its plan is deleted.
// Keeps today (and any day still ahead); returns the same object when nothing is old.
export const pruneOldPlans = (plans = {}, todayKey = today()) => {
  const keys = Object.keys(plans);
  const kept = keys.filter((k) => k >= todayKey);
  return kept.length === keys.length ? plans : Object.fromEntries(kept.map((k) => [k, plans[k]]));
};
