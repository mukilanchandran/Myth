// Small helpers the chat actions share (actions.js, manageActions.js).
import * as chrono from 'chrono-node';
import dayjs from 'dayjs';

export const stateOf = (store) => (store.getState ? store.getState() : store);
export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
export const clean = (v, n = 200) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim().slice(0, n));

// "tomorrow", "next friday", "2026-10-02" → YYYY-MM-DD (or null)
// `forward: false` is for things that already happened (work logs): "monday" means the last one
export function toDate(v, now = new Date(), forward = true) {
  const s = clean(v, 60);
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = chrono.parseDate(s, now, { forwardDate: forward });
  if (!d) return null;
  const day = !forward && dayjs(d).isAfter(dayjs(now), 'day') ? dayjs(d).subtract(7, 'day') : dayjs(d);
  return day.format('YYYY-MM-DD');
}
export const toTime = (v) => { const m = clean(v, 20).match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i); if (!m) return null; let h = +m[1]; if (m[3]) { if (/pm/i.test(m[3]) && h < 12) h += 12; if (/am/i.test(m[3]) && h === 12) h = 0; } return `${String(h).padStart(2, '0')}:${m[2] ?? '00'}`; };

export const findByName = (list, name, key = 'name') => {
  const n = clean(name, 80).toLowerCase();
  if (!n) return null;
  return list.find((x) => (x[key] ?? '').toLowerCase() === n) ?? list.find((x) => (x[key] ?? '').toLowerCase().includes(n) || n.includes((x[key] ?? '').toLowerCase())) ?? null;
};
