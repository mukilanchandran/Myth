// Calendar events and reminders.
import { completePatch } from '../../ai/reminders/reminders.js';
import { uid, today } from '../helpers.js';

export const scheduleSlice = (set, get) => ({
  // ---------- events (calendar) ----------
  events: [],
  addEvent: (e) =>
    set((s) => ({
      events: [
        { id: uid(), title: '', date: today(), time: null, end: null, kind: 'event', yearly: false, repeat: 'none', location: null, notes: '', ...e },
        ...s.events,
      ],
    })),
  deleteEvent: (id) => set((s) => ({ events: s.events.filter((e) => e.id !== id) })),
  updateEvent: (id, patch) =>
    set((s) => ({ events: s.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) })),

  // ---------- reminders ----------
  // { id, title, note, date, time|null, repeat: none|daily|weekdays|weekly|monthly|yearly,
  //   category, done, doneAt, snoozedUntil, timesDone, lastDoneAt, source, created }
  reminders: [],
  addReminder: (r) => {
    const id = uid();
    set((s) => ({
      reminders: [
        { id, title: '', note: '', date: today(), time: null, repeat: 'none', category: 'personal', done: false, doneAt: null, snoozedUntil: null, timesDone: 0, source: 'manual', created: new Date().toISOString(), ...r },
        ...(s.reminders ?? []),
      ],
    }));
    get().addXp('capture');
    return id;
  },
  updateReminder: (id, patch) =>
    set((s) => ({ reminders: (s.reminders ?? []).map((r) => (r.id === id ? { ...r, ...patch } : r)) })),
  // a one-off closes; a repeat rolls forward to its next date (see ai/reminders/reminders.js)
  completeReminder: (id) =>
    set((s) => ({ reminders: (s.reminders ?? []).map((r) => (r.id === id ? { ...r, ...completePatch(r) } : r)) })),
  snoozeReminder: (id, until) =>
    set((s) => ({ reminders: (s.reminders ?? []).map((r) => (r.id === id ? { ...r, snoozedUntil: until } : r)) })),
  reopenReminder: (id) =>
    set((s) => ({ reminders: (s.reminders ?? []).map((r) => (r.id === id ? { ...r, done: false, doneAt: null, snoozedUntil: null } : r)) })),
  deleteReminder: (id) => set((s) => ({ reminders: (s.reminders ?? []).filter((r) => r.id !== id) })),
});
