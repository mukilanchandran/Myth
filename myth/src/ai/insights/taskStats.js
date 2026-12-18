// The numbers behind the Tasks dashboard: what got done each day, the weekly
// goal, finishing on time, the streak, focus time from Track, progress per
// project, who you are waiting on, and the one task to do now.
import dayjs from 'dayjs';

const key = (d) => dayjs(d).format('YYYY-MM-DD');
const isOpen = (t) => t.status !== 'done';

/** Tasks finished and added per day for the last `days` days (oldest first). */
export function completionsByDay(tasks = [], days = 30, now = dayjs()) {
  const done = {};
  const added = {};
  tasks.forEach((t) => {
    if (t.completedAt) done[key(t.completedAt)] = (done[key(t.completedAt)] ?? 0) + 1;
    if (t.created) added[key(t.created)] = (added[key(t.created)] ?? 0) + 1;
  });
  return Array.from({ length: days }, (_, i) => {
    const d = now.subtract(days - 1 - i, 'day');
    return { date: key(d), label: d.format('MMM D'), done: done[key(d)] ?? 0, added: added[key(d)] ?? 0 };
  });
}

/** Days in a row (up to today, or yesterday if nothing is done yet today) with at least one task finished. */
export function doneStreak(tasks = [], now = dayjs()) {
  const days = new Set(tasks.filter((t) => t.completedAt).map((t) => key(t.completedAt)));
  let n = 0;
  for (let i = days.has(key(now)) ? 0 : 1; days.has(key(now.subtract(i, 'day'))); i++) n++;
  return n;
}

/** Of the tasks with a due date finished in the last 30 days, the share finished on or before it. */
export function onTimeRate(tasks = [], now = dayjs()) {
  const recent = tasks.filter((t) => t.completedAt && t.due && dayjs(t.completedAt).isAfter(now.subtract(30, 'day')));
  if (!recent.length) return null;
  return Math.round((recent.filter((t) => key(t.completedAt) <= t.due).length / recent.length) * 100);
}

/** Monday-first week the date belongs to. */
export function weekOf(now = dayjs()) {
  const monday = now.subtract((now.day() + 6) % 7, 'day').startOf('day');
  return Array.from({ length: 7 }, (_, i) => monday.add(i, 'day'));
}

/** Minutes of Track work per day this week (Mon → Sun). */
export function focusThisWeek(worklog = [], now = dayjs()) {
  const mins = {};
  worklog.forEach((e) => { if (e.date) mins[e.date] = (mins[e.date] ?? 0) + (e.minutes ?? 0); });
  return weekOf(now).map((d) => ({ day: d.format('dd'), date: key(d), minutes: mins[key(d)] ?? 0, today: d.isSame(now, 'day') }));
}

export function weekSummary(tasks = [], worklog = [], goal = 15, now = dayjs()) {
  const week = weekOf(now);
  const from = key(week[0]);
  const lastFrom = key(week[0].subtract(7, 'day'));
  const done = tasks.filter((t) => t.completedAt && key(t.completedAt) >= from).length;
  const doneLast = tasks.filter((t) => t.completedAt && key(t.completedAt) >= lastFrom && key(t.completedAt) < from).length;
  const focus = focusThisWeek(worklog, now);
  const open = tasks.filter(isOpen);
  const today = key(now);
  return {
    done, doneLast, goal, goalPct: goal ? Math.min(100, Math.round((done / goal) * 100)) : 0,
    focusMinutes: focus.reduce((a, d) => a + d.minutes, 0), focus,
    open: open.length,
    dueToday: open.filter((t) => t.due === today).length,
    overdue: open.filter((t) => t.due && t.due < today).length,
    onTime: onTimeRate(tasks, now),
    streak: doneStreak(tasks, now),
  };
}

/** One card per active project: tasks done / total, days to the deadline, what's next. */
export function projectProgress(projects = [], tasks = [], now = dayjs()) {
  return projects
    .filter((p) => p.status !== 'done')
    .map((p) => {
      const mine = tasks.filter((t) => t.projectId === p.id);
      const done = mine.filter((t) => !isOpen(t)).length;
      const next = mine.filter(isOpen).sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || b.priority - a.priority)[0] ?? null;
      return {
        id: p.id, name: p.name, color: p.color, total: mine.length, done,
        pct: mine.length ? Math.round((done / mine.length) * 100) : 0,
        daysLeft: p.deadline ? dayjs(p.deadline).startOf('day').diff(now.startOf('day'), 'day') : null,
        next,
      };
    })
    .filter((p) => p.total > 0 || p.daysLeft != null)
    .sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999) || b.total - a.total);
}

/** People you are waiting on, with their open tasks (longest wait first). */
export function waitingOn(tasks = []) {
  const people = {};
  tasks.filter((t) => isOpen(t) && t.waitingOn).forEach((t) => {
    const name = t.waitingOn.trim();
    const k = name.toLowerCase();
    (people[k] ??= { name, tasks: [] }).tasks.push(t);
  });
  return Object.values(people)
    .map((p) => ({ ...p, since: p.tasks.map((t) => t.created).sort()[0] ?? null }))
    .sort((a, b) => (a.since ?? '').localeCompare(b.since ?? ''));
}

/** The one open task to do now: overdue, then due today, then highest priority, then soonest. */
export function focusTask(tasks = [], now = dayjs()) {
  const today = key(now);
  const score = (t) => (t.due && t.due < today ? 3000 : 0) + (t.due === today ? 2000 : 0) + (t.status === 'doing' ? 500 : 0) + t.priority * 100 - (t.due ? dayjs(t.due).diff(now, 'day') : 60);
  return tasks.filter((t) => isOpen(t) && !t.waitingOn && t.status !== 'blocked').sort((a, b) => score(b) - score(a))[0] ?? null;
}
