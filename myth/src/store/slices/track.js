// Track: the daily work log, its timer and summaries.
import dayjs from 'dayjs';
import { placeEntry, fromMin, inferProject, projectPool } from '../../ai/insights/worklog.js';
import { uid, today } from '../helpers.js';

export const trackSlice = (set, get) => ({
  // ---------- Track: the daily work log (see ai/insights/worklog.js) ----------
  // A day is the list of what got done: { id, title, note (description), status: done|progress|review|blocked,
  //   date, projectId|null, project (free-text name), category, source: manual|timer|ai|capture|suggested, created,
  //   minutes (0 = no time recorded), start/end 'HH:mm' (only when a clock time was given — the timer, "3pm-4pm") }
  worklog: [],
  worklogSummaries: {}, // 'YYYY-MM-DD' -> { text, source: ai|manual, updated } — no entry = the automatic summary
  worklogTimer: null,   // { title, projectId, project, category, note, startedAt } — the running timer
  addWorkLog: (e) => {
    const date = e.date ?? today();
    // time is optional: a clock time is kept, a bare duration is kept, nothing is fine too
    const slot = e.start || e.end
      ? placeEntry({ date, minutes: e.minutes, start: e.start, end: e.end }, get().worklog ?? [])
      : { start: null, end: null, minutes: Math.max(0, Math.round(Number(e.minutes) || 0)), approx: false };
    const entry = {
      id: uid(), title: '', note: '', status: 'done', projectId: null, project: '', category: 'dev', source: 'manual',
      created: new Date().toISOString(), ...e, date, ...slot,
    };
    // no project given: a project the title names (a real one, or a name used in the log before)
    if (!entry.projectId && !entry.project) {
      const hit = inferProject(entry.title, projectPool(get().projects, get().worklog ?? []));
      if (hit) { entry.projectId = hit.id; entry.project = hit.name; }
    }
    set((s) => ({ worklog: [entry, ...(s.worklog ?? [])] }));
    get().addXp('capture');
    return entry;
  },
  updateWorkLog: (id, patch) =>
    set((s) => ({
      worklog: (s.worklog ?? []).map((w) => {
        if (w.id !== id) return w;
        const next = { ...w, ...patch };
        const clock = (next.start || next.end) && ('start' in patch || 'end' in patch);
        return clock ? { ...next, ...placeEntry(next, (s.worklog ?? []).filter((x) => x.id !== id)) } : next;
      }),
    })),
  deleteWorkLog: (id) => set((s) => ({ worklog: (s.worklog ?? []).filter((w) => w.id !== id) })),
  // one timer at a time: starting a new one files the running one first
  startWorkTimer: (t) => {
    if (get().worklogTimer) get().stopWorkTimer();
    const timer = { title: '', projectId: null, project: '', category: 'dev', note: '', ...t, startedAt: new Date().toISOString() };
    set({ worklogTimer: timer });
    return timer;
  },
  // stop → a log entry with the real start and end (under a minute is dropped)
  stopWorkTimer: ({ discard = false } = {}) => {
    const timer = get().worklogTimer;
    if (!timer) return null;
    set({ worklogTimer: null });
    const began = dayjs(timer.startedAt);
    const minutes = Math.round(dayjs().diff(began, 'second') / 60);
    if (discard || minutes < 1) return null;
    // a timer started from a task adds its time to that task
    if (timer.taskId) set((s) => ({ tasks: (s.tasks ?? []).map((t) => (t.id === timer.taskId ? { ...t, spentMinutes: (t.spentMinutes ?? 0) + minutes } : t)) }));
    // a timer that ran past midnight is filed on the day it started
    const startMin = began.hour() * 60 + began.minute();
    return get().addWorkLog({
      title: timer.title || 'Focused work', note: timer.note, projectId: timer.projectId, project: timer.project, category: timer.category,
      date: began.format('YYYY-MM-DD'), start: fromMin(startMin), end: fromMin(Math.max(startMin + 1, startMin + minutes)), source: 'timer',
    });
  },
  setWorkSummary: (date, text, source = 'manual') =>
    set((s) => {
      const next = { ...(s.worklogSummaries ?? {}) };
      if (text && text.trim()) next[date] = { text: text.trim(), source, updated: new Date().toISOString() };
      else delete next[date];
      return { worklogSummaries: next };
    }),
});
