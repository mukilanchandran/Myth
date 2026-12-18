// The chat's "manage" actions: change, delete, tick off and read back what is
// already in every module (tasks, projects, calendar, habits, money, journal,
// learning, today's plan, settings). actions.js adds them to the registry.
// Framework-free, so the node tests run them against a plain store.
import dayjs from 'dayjs';
import { stateOf, clean, toDate, toTime, findByName } from './actionUtils.js';
import { occursOn, EVENT_REPEATS } from '../day/occurrences.js';
import { readMinutes, fmtEstimate } from '../capture/taskQuickAdd.js';

const REPEAT_KEYS = ['none', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly'];
const toRepeat = (v) => {
  const r = clean(v, 20).toLowerCase().replace(/^every\s+/, '').replace(/^(day)$/, 'daily').replace(/^(week)$/, 'weekly').replace(/^(month)$/, 'monthly').replace(/^(year)$/, 'yearly').replace(/^weekday$/, 'weekdays');
  return REPEAT_KEYS.includes(r) ? r : r === 'never' || r === 'no' ? 'none' : null;
};
const TASK_STATUS = { todo: 'todo', 'to do': 'todo', open: 'todo', doing: 'doing', 'in progress': 'doing', started: 'doing', review: 'review', 'in review': 'review', blocked: 'blocked', done: 'done', complete: 'done', completed: 'done' };
const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
const day = (d) => dayjs(d).format('ddd, MMM D');
const num = (v) => { const n = Number(String(v ?? '').replace(/[^\d.-]/g, '')); return Number.isFinite(n) ? n : null; };
const list = (title, rows, empty) => (rows.length ? [title, ...rows.map((r) => `• ${r}`)].join('\n') : empty);

// ---------- tasks ----------
const openTask = (s, title) => findByName(s.tasks.filter((t) => t.status !== 'done'), title, 'title') ?? findByName(s.tasks, title, 'title');

const taskActions = {
  update_task: { desc: 'update_task {title, newTitle?, due?, priority?(1-5), status?(todo|doing|review|blocked|done), project?, notes?, repeat?(none|daily|weekdays|weekly|monthly|yearly), tags?([..] replaces), addTag?, estimate?("45m"), waitingOn?(person, "" clears)}', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const t = openTask(s, a.title);
    if (!t) return `No task matches "${clean(a.title)}"`;
    const patch = {};
    const said = [];
    if (a.newTitle) { patch.title = clean(a.newTitle, 120); said.push(`renamed to "${patch.title}"`); }
    if (a.due !== undefined) { patch.due = a.due ? toDate(a.due) : null; said.push(patch.due ? `due ${day(patch.due)}` : 'no due date'); }
    if (a.priority) { patch.priority = Math.min(5, Math.max(1, Number(a.priority) || 3)); said.push(`priority ${patch.priority}`); }
    if (a.notes !== undefined) { patch.desc = clean(a.notes, 2000); said.push('notes saved'); }
    if (a.repeat) { const r = toRepeat(a.repeat); if (r) { patch.repeat = r; said.push(r === 'none' ? 'no longer repeats' : `repeats ${r}`); } }
    const tag = (x) => clean(x, 30).toLowerCase().replace(/^[@#]/, '');
    if (Array.isArray(a.tags)) { patch.tags = a.tags.map(tag).filter(Boolean); said.push(patch.tags.length ? `tags ${patch.tags.join(', ')}` : 'no tags'); }
    if (a.addTag) { patch.tags = [...new Set([...(patch.tags ?? t.tags ?? []), tag(a.addTag)])]; said.push(`tagged ${tag(a.addTag)}`); }
    if (a.estimate !== undefined) { patch.estimate = readMinutes(a.estimate); said.push(patch.estimate ? `about ${fmtEstimate(patch.estimate)}` : 'no estimate'); }
    if (a.waitingOn !== undefined) { patch.waitingOn = clean(a.waitingOn, 60) || null; said.push(patch.waitingOn ? `waiting on ${patch.waitingOn}` : 'not waiting'); }
    if (a.project !== undefined) {
      const p = a.project ? findByName(s.projects, a.project) : null;
      if (a.project && !p) return `No project called "${clean(a.project)}"`;
      patch.projectId = p?.id ?? null; said.push(p ? `in ${p.name}` : 'no project');
    }
    const status = a.status ? TASK_STATUS[clean(a.status, 20).toLowerCase()] : null;
    if (status === 'done') { if (Object.keys(patch).length) s.updateTask(t.id, patch); s.completeTask(t.id); said.push('done'); }
    else {
      if (status) { patch.status = status; patch.completedAt = null; said.push(status); }
      if (!Object.keys(patch).length) return `Nothing to change on "${t.title}"`;
      s.updateTask(t.id, patch);
    }
    return `"${t.title}" — ${said.join(', ')}`;
  } },
  reopen_task: { desc: 'reopen_task {title} — undo a completed task', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const t = findByName(s.tasks.filter((x) => x.status === 'done'), a.title, 'title');
    if (!t) return `No finished task matches "${clean(a.title)}"`;
    s.updateTask(t.id, { status: 'todo', completedAt: null });
    return `"${t.title}" is open again`;
  } },
  delete_task: { desc: 'delete_task {title}', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const t = openTask(s, a.title);
    if (!t) return `No task matches "${clean(a.title)}"`;
    s.deleteTask(t.id);
    return `Task "${t.title}" deleted`;
  } },
  add_subtask: { desc: 'add_subtask {task, text} — a checklist step inside a task (several: text as an array)', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const t = openTask(s, a.task ?? a.title);
    if (!t) return `No task matches "${clean(a.task ?? a.title)}"`;
    const steps = (Array.isArray(a.text) ? a.text : [a.text]).map((x) => clean(x, 120)).filter(Boolean);
    if (!steps.length) return 'A subtask needs text';
    steps.forEach((x) => s.addSubtask(t.id, x));
    return `${steps.length === 1 ? `"${steps[0]}"` : `${steps.length} steps`} added to "${t.title}"`;
  } },
  complete_subtask: { desc: 'complete_subtask {task, text}', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const t = openTask(s, a.task ?? a.title);
    if (!t) return `No task matches "${clean(a.task ?? a.title)}"`;
    const st = findByName((t.subtasks ?? []).filter((x) => !x.done), a.text, 'text');
    if (!st) return `"${t.title}" has no open step like "${clean(a.text)}"`;
    s.toggleSubtask(t.id, st.id);
    const left = (stateOf(ctx.store).tasks.find((x) => x.id === t.id)?.subtasks ?? []).filter((x) => !x.done).length;
    return `"${st.text}" ticked in "${t.title}"${left ? ` — ${left} step${left > 1 ? 's' : ''} left` : ' — all steps done'}`;
  } },
  duplicate_task: { desc: 'duplicate_task {title}', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const t = openTask(s, a.title);
    if (!t) return `No task matches "${clean(a.title)}"`;
    s.duplicateTask(t.id);
    return `"${t.title}" copied`;
  } },
  reschedule_overdue: { desc: 'reschedule_overdue {to?(default today)} — move every overdue task to one day', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const to = toDate(a.to) ?? dayjs().format('YYYY-MM-DD');
    const n = s.rescheduleOverdue(to);
    return n ? `${n} overdue task${n > 1 ? 's' : ''} moved to ${day(to)}` : 'Nothing is overdue';
  } },
  list_tasks: { desc: 'list_tasks {filter?(today|overdue|week|open|done|all|waiting), project?, tag?}', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const f = clean(a.filter, 10).toLowerCase() || 'open';
    const today = dayjs().format('YYYY-MM-DD');
    const p = a.project ? findByName(s.projects, a.project) : null;
    const tg = clean(a.tag, 30).toLowerCase().replace(/^[@#]/, '');
    let rows = s.tasks.filter((t) => (p ? t.projectId === p.id : true) && (!tg || (t.tags ?? []).includes(tg)));
    rows = rows.filter((t) => {
      if (f === 'done') return t.status === 'done';
      if (f === 'all') return true;
      if (t.status === 'done') return false;
      if (f === 'waiting') return !!t.waitingOn;
      if (f === 'today') return t.due && t.due <= today;
      if (f === 'overdue') return t.due && t.due < today;
      if (f === 'week') return t.due && t.due <= dayjs().add(7, 'day').format('YYYY-MM-DD');
      return true;
    }).sort((x, y) => (x.due ?? '9999').localeCompare(y.due ?? '9999') || y.priority - x.priority);
    return list(`Tasks (${f}${p ? ` · ${p.name}` : ''}):`, rows.slice(0, 15).map((t) => `${t.title}${t.waitingOn ? ` · waiting on ${t.waitingOn}` : ''}${t.estimate ? ` · ~${fmtEstimate(t.estimate)}` : ''}${t.due ? ` · ${t.due < today && t.status !== 'done' ? 'overdue ' : ''}${day(t.due)}` : ''}${t.priority >= 4 ? ` · P${t.priority}` : ''}`), `No ${f} tasks${p ? ` in ${p.name}` : ''}`);
  } },
};

// ---------- projects ----------
const projectActions = {
  update_project: { desc: 'update_project {name, newName?, deadline?, status?(active|paused|done), desc?}', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const p = findByName(s.projects, a.name);
    if (!p) return `No project called "${clean(a.name)}"`;
    const patch = {};
    if (a.newName) patch.name = clean(a.newName, 80);
    if (a.deadline !== undefined) patch.deadline = a.deadline ? toDate(a.deadline) : null;
    if (a.desc !== undefined) patch.desc = clean(a.desc, 1000);
    const st = clean(a.status, 12).toLowerCase();
    if (['active', 'paused', 'done'].includes(st)) patch.status = st;
    if (!Object.keys(patch).length) return `Nothing to change on "${p.name}"`;
    s.updateProject(p.id, patch);
    return `Project "${p.name}" updated${patch.status ? ` — ${patch.status}` : ''}${patch.deadline ? ` — deadline ${day(patch.deadline)}` : ''}`;
  } },
  delete_project: { desc: 'delete_project {name} — its tasks stay, without a project', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const p = findByName(s.projects, a.name);
    if (!p) return `No project called "${clean(a.name)}"`;
    s.deleteProject(p.id);
    return `Project "${p.name}" deleted (its tasks are kept)`;
  } },
  list_projects: { desc: 'list_projects', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    return list('Projects:', s.projects.map((p) => {
      const ts = s.tasks.filter((t) => t.projectId === p.id);
      const done = ts.filter((t) => t.status === 'done').length;
      return `${p.name} · ${p.status}${ts.length ? ` · ${done}/${ts.length} tasks` : ''}${p.deadline ? ` · due ${day(p.deadline)}` : ''}`;
    }), 'No projects yet');
  } },
};

// ---------- calendar ----------
const findEvent = (s, title, date) => {
  const d = date ? toDate(date) : null;
  const pool = d ? s.events.filter((e) => occursOn(e, d)) : s.events;
  return findByName(pool, title, 'title');
};

const calendarActions = {
  update_event: { desc: 'update_event {title, date?(which one), newTitle?, newDate?, time?, end?, location?, notes?, repeat?(none|daily|weekdays|weekly|monthly|yearly)} — also to move/reschedule', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const e = findEvent(s, a.title, a.date);
    if (!e) return `No calendar entry matches "${clean(a.title)}"`;
    const patch = {};
    if (a.newTitle) patch.title = clean(a.newTitle, 120);
    if (a.newDate) { const d = toDate(a.newDate); if (d) patch.date = d; }
    if (a.time !== undefined) patch.time = a.time ? toTime(a.time) : null;
    if (a.end !== undefined) patch.end = a.end ? toTime(a.end) : null;
    if (a.location !== undefined) patch.location = clean(a.location, 120) || null;
    if (a.notes !== undefined) patch.notes = clean(a.notes, 1000);
    if (a.repeat) { const r = toRepeat(a.repeat); if (r) { patch.repeat = r; patch.yearly = r === 'yearly'; } }
    if (!Object.keys(patch).length) return `Nothing to change on "${e.title}"`;
    s.updateEvent(e.id, patch);
    const now = { ...e, ...patch };
    return `"${now.title}" — ${day(now.date)}${now.time ? ` at ${now.time}` : ''}${now.repeat && now.repeat !== 'none' ? ` · ${EVENT_REPEATS[now.repeat].toLowerCase()}` : ''}`;
  } },
  delete_event: { desc: 'delete_event {title, date?} — a meeting, event, birthday or bill on the calendar', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const e = findEvent(s, a.title, a.date);
    if (!e) return `No calendar entry matches "${clean(a.title)}"`;
    s.deleteEvent(e.id);
    return `"${e.title}" removed from the calendar`;
  } },
  list_events: { desc: 'list_events {from?, days?(default 7)} — what is on the calendar', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const from = dayjs(toDate(a.from) ?? undefined).startOf('day');
    const days = Math.min(60, Math.max(1, Number(a.days) || 7));
    const rows = [];
    for (let i = 0; i < days; i++) {
      const d = from.add(i, 'day');
      s.events.filter((e) => occursOn(e, d)).sort((x, y) => (x.time ?? '99').localeCompare(y.time ?? '99'))
        .forEach((e) => rows.push(`${day(d)}${e.time ? ` ${e.time}` : ''} — ${e.title}${e.kind && e.kind !== 'event' ? ` (${e.kind})` : ''}`));
    }
    return list(`Calendar, ${days === 1 ? day(from) : `next ${days} days`}:`, rows.slice(0, 25), `Nothing on the calendar ${days === 1 ? `on ${day(from)}` : `in the next ${days} days`}`);
  } },
};

// ---------- habits ----------
const streakOf = (h, upto = dayjs()) => {
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const k = upto.subtract(i, 'day').format('YYYY-MM-DD');
    if (h.log[k]) n++; else if (i === 0) continue; else break;
  }
  return n;
};

const habitActions = {
  check_habit: { desc: 'check_habit {name, date?} — mark a habit done for a day (default today)', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const h = findByName(s.habits, a.name ?? a.title);
    if (!h) return `No habit called "${clean(a.name ?? a.title)}"`;
    const d = toDate(a.date, new Date(), false) ?? dayjs().format('YYYY-MM-DD');
    if (h.log[d]) return `"${h.name}" was already done ${d === dayjs().format('YYYY-MM-DD') ? 'today' : `on ${day(d)}`}`;
    s.toggleHabit(h.id, d);
    return `"${h.name}" done ✔ — ${streakOf(stateOf(ctx.store).habits.find((x) => x.id === h.id))}-day streak`;
  } },
  uncheck_habit: { desc: 'uncheck_habit {name, date?}', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const h = findByName(s.habits, a.name ?? a.title);
    if (!h) return `No habit called "${clean(a.name ?? a.title)}"`;
    const d = toDate(a.date, new Date(), false) ?? dayjs().format('YYYY-MM-DD');
    if (!h.log[d]) return `"${h.name}" wasn't marked on ${day(d)}`;
    s.toggleHabit(h.id, d);
    return `"${h.name}" unmarked for ${day(d)}`;
  } },
  update_habit: { desc: 'update_habit {name, newName?, target?(days per week 1-7), archived?(true|false)}', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const h = findByName(s.habits, a.name ?? a.title);
    if (!h) return `No habit called "${clean(a.name ?? a.title)}"`;
    const patch = {};
    if (a.newName) patch.name = clean(a.newName, 80);
    if (a.target) patch.target = Math.min(7, Math.max(1, Number(a.target) || 7));
    if (a.archived !== undefined) patch.archived = a.archived === true || a.archived === 'true';
    if (!Object.keys(patch).length) return `Nothing to change on "${h.name}"`;
    s.updateHabit(h.id, patch);
    return `"${patch.name ?? h.name}" updated${patch.target ? ` — goal ${patch.target}×/week` : ''}${patch.archived !== undefined ? (patch.archived ? ' — archived' : ' — back on the list') : ''}`;
  } },
  delete_habit: { desc: 'delete_habit {name}', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const h = findByName(s.habits, a.name ?? a.title);
    if (!h) return `No habit called "${clean(a.name ?? a.title)}"`;
    s.deleteHabit(h.id);
    return `Habit "${h.name}" deleted`;
  } },
  habit_stats: { desc: 'habit_stats {name?} — streaks and this month', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const pick = a.name ? [findByName(s.habits, a.name)].filter(Boolean) : s.habits.filter((h) => !h.archived);
    const month = dayjs().startOf('month');
    return list('Habits:', pick.map((h) => {
      const days = dayjs().diff(month, 'day') + 1;
      const done = Object.keys(h.log).filter((k) => !dayjs(k).isBefore(month, 'day')).length;
      return `${h.name} · ${streakOf(h)}-day streak · ${done}/${days} days this month${h.log[dayjs().format('YYYY-MM-DD')] ? ' · done today' : ''}`;
    }), a.name ? `No habit called "${clean(a.name)}"` : 'No habits yet');
  } },
};

// ---------- money ----------
const findTransaction = (s, a) => {
  const amount = num(a.amount);
  const words = clean(a.match ?? a.note ?? a.category, 80).toLowerCase();
  const d = a.date ? toDate(a.date, new Date(), false) : null;
  return s.transactions.find((t) =>
    (!amount || t.amount === amount) && (!d || t.date === d) &&
    (!words || `${t.note} ${t.category}`.toLowerCase().includes(words))) ?? null;
};

const monthTotals = (s, m) => {
  const rows = s.transactions.filter((t) => dayjs(t.date).isSame(m, 'month'));
  const spent = rows.filter((t) => t.type === 'expense').reduce((x, t) => x + t.amount, 0);
  const earned = rows.filter((t) => t.type === 'income').reduce((x, t) => x + t.amount, 0);
  const byCat = {};
  rows.filter((t) => t.type === 'expense').forEach((t) => { byCat[t.category] = (byCat[t.category] ?? 0) + t.amount; });
  return { spent, earned, byCat };
};

const moneyActions = {
  update_transaction: { desc: 'update_transaction {match?(note/category words), amount?(to find it), date?, newAmount?, category?, note?, newDate?}', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const t = findTransaction(s, a);
    if (!t) return 'No matching expense or income found';
    const patch = {};
    if (a.newAmount) { const n = num(a.newAmount); if (n > 0) patch.amount = n; }
    if (a.category) patch.category = clean(a.category, 40);
    if (a.note !== undefined && a.match) patch.note = clean(a.note, 120);
    if (a.newDate) { const d = toDate(a.newDate, new Date(), false); if (d) patch.date = d; }
    if (!Object.keys(patch).length) return 'Nothing to change';
    s.updateTransaction(t.id, patch);
    const now = { ...t, ...patch };
    return `${now.type === 'income' ? 'Income' : 'Expense'} updated — ${rupees(now.amount)} · ${now.category}${now.note ? ` · ${now.note}` : ''}`;
  } },
  delete_transaction: { desc: 'delete_transaction {match?(note/category words), amount?, date?}', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const t = findTransaction(s, a);
    if (!t) return 'No matching expense or income found';
    s.deleteTransaction(t.id);
    return `${t.type === 'income' ? 'Income' : 'Expense'} ${rupees(t.amount)}${t.note ? ` (${t.note})` : ''} on ${day(t.date)} deleted`;
  } },
  set_budget: { desc: 'set_budget {category ("Total" for the whole month), amount (0 removes it)} — a monthly spending limit', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const cat = clean(a.category, 40) || 'Total';
    const amount = num(a.amount) ?? 0;
    s.setBudget(cat, amount);
    if (!amount) return `Budget for ${cat} removed`;
    const { spent, byCat } = monthTotals(stateOf(ctx.store), dayjs());
    const used = cat === 'Total' ? spent : byCat[cat] ?? 0;
    return `${cat} budget set to ${rupees(amount)}/month — ${rupees(used)} used so far (${Math.round((used / amount) * 100)}%)`;
  } },
  finance_summary: { desc: 'finance_summary {month?("this month", "last month", "2026-11")}', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const m = /last/i.test(a.month ?? '') ? dayjs().subtract(1, 'month') : /^\d{4}-\d{2}$/.test(a.month ?? '') ? dayjs(`${a.month}-01`) : dayjs();
    const { spent, earned, byCat } = monthTotals(s, m);
    const budgets = s.budgets ?? {};
    const cats = Object.entries(byCat).sort((x, y) => y[1] - x[1]).map(([c, v]) => `${c} ${rupees(v)}${budgets[c] ? ` of ${rupees(budgets[c])}${v > budgets[c] ? ' ⚠ over' : ''}` : ''}`);
    return [`${m.format('MMMM YYYY')}: spent ${rupees(spent)}, earned ${rupees(earned)}, net ${rupees(earned - spent)}${budgets.Total ? ` · budget ${rupees(budgets.Total)}${spent > budgets.Total ? ' ⚠ over' : ''}` : ''}`, ...cats.slice(0, 8).map((c) => `• ${c}`)].join('\n');
  } },
};

// ---------- journal, learning, today's plan, settings ----------
const LEARN_STAGE = { want: 0, queue: 0, 'want to learn': 0, learning: 1, 'in progress': 1, applied: 2, taught: 3, shared: 3 };

const lifeActions = {
  delete_journal: { desc: 'delete_journal {date?, match?} — a journal entry', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const d = a.date ? toDate(a.date, new Date(), false) : null;
    const words = clean(a.match, 60).toLowerCase();
    const j = s.journal.find((x) => (!d || x.date === d) && (!words || (x.text ?? '').toLowerCase().includes(words)));
    if (!j) return 'No matching journal entry';
    s.deleteJournalEntry(j.id);
    return `Journal entry from ${day(j.date)} deleted`;
  } },
  update_learning: { desc: 'update_learning {title, newTitle?, stage?(want|learning|applied|taught), progress?(0-100), targetDate?, notes?, link?}', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const l = findByName(s.learning, a.title, 'title');
    if (!l) return `Nothing in Learning called "${clean(a.title)}"`;
    const patch = {};
    if (a.newTitle) patch.title = clean(a.newTitle, 100);
    const st = LEARN_STAGE[clean(a.stage, 20).toLowerCase()];
    if (st !== undefined) patch.stage = st;
    if (a.progress !== undefined) patch.progress = Math.min(100, Math.max(0, Math.round(num(a.progress) ?? 0)));
    if (a.targetDate !== undefined) patch.targetDate = a.targetDate ? toDate(a.targetDate) : null;
    if (a.notes !== undefined) patch.notes = clean(a.notes, 4000);
    if (a.link) { const url = /^https?:\/\//i.test(a.link) ? clean(a.link, 400) : `https://${clean(a.link, 400)}`; patch.links = [...(l.links ?? []), { title: url.replace(/^https?:\/\//, '').split('/')[0], url }]; }
    if (patch.progress === 100 && (patch.stage ?? l.stage) < 2) patch.stage = 2;
    if (!Object.keys(patch).length) return `Nothing to change on "${l.title}"`;
    s.updateLearning(l.id, patch);
    return `"${patch.title ?? l.title}" updated${patch.progress !== undefined ? ` — ${patch.progress}%` : ''}${patch.targetDate ? ` — target ${day(patch.targetDate)}` : ''}`;
  } },
  delete_learning: { desc: 'delete_learning {title}', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const l = findByName(s.learning, a.title, 'title');
    if (!l) return `Nothing in Learning called "${clean(a.title)}"`;
    s.deleteLearning(l.id);
    return `"${l.title}" removed from Learning`;
  } },
  complete_plan_item: { desc: "complete_plan_item {text} — tick a pill on today's plan", run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const items = s.plans?.[dayjs().format('YYYY-MM-DD')] ?? [];
    const it = findByName(items.filter((i) => !i.done), a.text ?? a.title, 'text');
    if (!it) return `Nothing open on today's plan like "${clean(a.text ?? a.title)}"`;
    s.togglePlanItem(it.id);
    return `"${it.text}" ticked off today's plan`;
  } },
  remove_plan_item: { desc: "remove_plan_item {text} — take a pill off today's plan", run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const items = s.plans?.[dayjs().format('YYYY-MM-DD')] ?? [];
    const it = findByName(items, a.text ?? a.title, 'text');
    if (!it) return `Nothing on today's plan like "${clean(a.text ?? a.title)}"`;
    s.deletePlanItem(it.id);
    return `"${it.text}" removed from today's plan`;
  } },
  update_setting: { desc: 'update_setting {name?(what to call the user), notifications?(true|false), notifyBudget?(notifications per day), quietStart?(hour 0-23), quietEnd?(hour 0-23), taskWeeklyGoal?(tasks to finish per week)}', run: (a, ctx) => {
    const s = stateOf(ctx.store);
    const patch = {};
    if (a.name) patch.name = clean(a.name, 40);
    if (a.notifications !== undefined) patch.notifications = a.notifications === true || a.notifications === 'true';
    if (a.notifyBudget !== undefined) patch.notifyBudget = Math.min(20, Math.max(0, Number(a.notifyBudget) || 0));
    if (a.quietStart !== undefined) patch.quietStart = Math.min(23, Math.max(0, Number(a.quietStart) || 0));
    if (a.taskWeeklyGoal !== undefined) patch.taskWeeklyGoal = Math.min(500, Math.max(1, Number(a.taskWeeklyGoal) || 15));
    if (a.quietEnd !== undefined) patch.quietEnd = Math.min(23, Math.max(0, Number(a.quietEnd) || 0));
    if (!Object.keys(patch).length) return 'Nothing to change in Settings';
    s.setSettings(patch);
    return `Settings updated — ${Object.entries(patch).map(([k, v]) => `${k}: ${v}`).join(', ')}`;
  } },
};

export const MANAGE_ACTIONS = { ...taskActions, ...projectActions, ...calendarActions, ...habitActions, ...moneyActions, ...lifeActions };
