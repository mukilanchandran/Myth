// The day: plan pills, focus blocks and the Myth Now sprint.
import dayjs from 'dayjs';
import { emptyLearn, learnSkip, learnStart, learnFinish } from '../../ai/day/mithNow.js';
import { uid, today, pruneOldPlans } from '../helpers.js';

export const daySlice = (set, get) => ({
  // ---------- day plan (morning "what I'll do today" stories) ----------
  plans: {}, // 'YYYY-MM-DD' -> [{id, text, done, doneAt}]
  addPlanItems: (texts, date = today()) =>
    set((s) => {
      const key = date;
      const existing = s.plans[key] ?? [];
      const fresh = texts
        .map((t) => t.trim())
        .filter((t) => t.length > 0 && !existing.some((e) => e.text.toLowerCase() === t.toLowerCase()))
        .map((t) => ({ id: uid(), text: t, done: false, doneAt: null }));
      return { plans: { ...s.plans, [key]: [...existing, ...fresh] } };
    }),
  // past days' plans are deleted automatically (see Shell.jsx)
  prunePlans: () =>
    set((s) => {
      const plans = pruneOldPlans(s.plans);
      return plans === s.plans ? {} : { plans };
    }),
  togglePlanItem: (id) => {
    const s = get();
    const key = today();
    const items = s.plans[key] ?? [];
    const target = items.find((i) => i.id === id);
    set({
      plans: {
        ...s.plans,
        [key]: items.map((i) =>
          i.id === id ? { ...i, done: !i.done, doneAt: !i.done ? new Date().toISOString() : null } : i
        ),
      },
    });
    if (target && !target.done) s.addXp('habit');
  },
  deletePlanItem: (id) =>
    set((s) => {
      const key = today();
      return { plans: { ...s.plans, [key]: (s.plans[key] ?? []).filter((i) => i.id !== id) } };
    }),

  // ---------- Life Command Center: focus blocks ----------
  // "Follow the plan" turns the suggested blocks into calendar events of
  // kind 'focus' (each linked to its task), marks the first task as in
  // progress and mirrors the titles into today's plan pills.
  applyPlan: (blocks) => {
    const s = get();
    const key = today();
    blocks.forEach((b) =>
      s.addEvent({ title: b.title, date: key, time: b.start, end: b.end, kind: 'focus', taskId: b.taskId })
    );
    const first = blocks[0] && s.tasks.find((t) => t.id === blocks[0].taskId);
    if (first && first.status === 'todo') s.updateTask(first.id, { status: 'doing' });
    if (blocks.length) s.addPlanItems(blocks.map((b) => b.title));
  },
  clearFocusBlocks: (date = today()) =>
    set((s) => ({ events: s.events.filter((e) => !(e.kind === 'focus' && e.date === date)) })),

  // ---------- MITH NOW: "What should I do now?" (see ai/day/mithNow.js) ----------
  // nowLearn is what Boss's choices have taught the engine (persisted).
  // nowSession is the focus sprint currently running from the Mith Now sheet.
  nowLearn: emptyLearn(),
  nowSession: null, // { taskId, title, eventId, startedAt, until: 'HH:mm', minutes }
  nowStart: (rec) => {
    const s = get();
    const task = s.tasks.find((t) => t.id === rec.id);
    if (!task) return null;
    const now = dayjs();
    const start = now.format('HH:mm');
    const end = now.add(rec.minutes, 'minute').format('HH:mm');
    // one focus block on today's calendar, linked to the task
    s.clearNowSession();
    s.addEvent({ title: task.title, date: today(), time: start, end, kind: 'focus', taskId: task.id });
    const eventId = get().events[0]?.id ?? null;
    if (task.status === 'todo') s.updateTask(task.id, { status: 'doing' });
    const session = { taskId: task.id, title: task.title, eventId, startedAt: now.toISOString(), until: end, minutes: rec.minutes };
    set((st) => ({ nowSession: session, nowLearn: learnStart(st.nowLearn, task, now) }));
    return session;
  },
  nowSkip: (taskId) => {
    const task = get().tasks.find((t) => t.id === taskId);
    if (!task) return;
    set((st) => ({ nowLearn: learnSkip(st.nowLearn, task, dayjs()) }));
  },
  // Done: the task completes, the real duration calibrates future estimates.
  nowFinish: () => {
    const s = get();
    const sess = s.nowSession;
    if (!sess) return;
    const task = s.tasks.find((t) => t.id === sess.taskId);
    const spent = Math.round(dayjs().diff(dayjs(sess.startedAt), 'minute'));
    if (task && task.status !== 'done') s.completeTask(task.id);
    if (sess.eventId) s.updateEvent(sess.eventId, { end: dayjs().format('HH:mm') });
    set((st) => ({ nowSession: null, nowLearn: task ? learnFinish(st.nowLearn, task, spent) : st.nowLearn }));
  },
  // Stop early: the task stays open, the focus block shrinks to what was used.
  clearNowSession: () => {
    const sess = get().nowSession;
    if (!sess) return;
    if (sess.eventId) {
      const spent = dayjs().diff(dayjs(sess.startedAt), 'minute');
      if (spent < 3) get().deleteEvent(sess.eventId);
      else get().updateEvent(sess.eventId, { end: dayjs().format('HH:mm') });
    }
    set({ nowSession: null });
  },
  resetNowLearn: () => set({ nowLearn: emptyLearn() }),
});
