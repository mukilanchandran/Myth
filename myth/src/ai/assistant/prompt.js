// What the model is told: the live data snapshot and the system prompt.
import dayjs from 'dayjs';
import { monthStats } from '../insights/insights';
import { visibleNotifications } from '../reminders/notifications.js';
import { groupReminders, describeWhen, REPEATS } from '../reminders/reminders';
import { dailyBrief, briefForAi } from '../day/dailyBrief';
import { commandCenter, fmtDuration } from '../day/commandCenter';
import { mithNow } from '../day/mithNow';
import { actionCatalogue } from './actions';
import { trackForAi } from '../insights/worklog';
import { weekSummary } from '../insights/taskStats';
import { LEARNING_STAGES, todayPlanItems, upcomingEvents } from './localAnswers';

// Files attached to messages in the current conversation, newest first.
export function chatFiles(state, extra = []) {
  const seen = new Set();
  const out = [];
  for (const f of [...extra, ...[...(state.chat ?? [])].reverse().flatMap((m) => m.files ?? [])]) {
    if (!f?.id || seen.has(f.id)) continue;
    seen.add(f.id);
    out.push(f);
  }
  return out;
}

// Build a compact but rich snapshot of the user's data for the model.
export function buildContext(state) {
  const { name } = state.settings;
  const today = dayjs().format('YYYY-MM-DD');
  const stats = monthStats(state, today);
  const open = state.tasks.filter((t) => t.status !== 'done').slice(0, 25);
  const recentDone = state.tasks
    .filter((t) => t.completedAt && dayjs(t.completedAt).isAfter(dayjs().subtract(7, 'day')))
    .slice(0, 15);
  const plan = todayPlanItems(state);
  const { points, streakCount } = state.xp;
  const cc = commandCenter(state);
  const rightNow = mithNow(state);
  return {
    user: name, today,
    // MITH NOW — the best use of the time until the next thing on the clock
    mithNow: {
      headline: rightNow.headline, minutesAvailable: rightNow.window.minutes,
      next: rightNow.window.next ? { title: rightNow.window.next.title, at: rightNow.window.next.at } : null,
      bestUse: rightNow.primary ? { task: rightNow.primary.title, minutes: rightNow.primary.minutes, why: rightNow.primary.why, partial: rightNow.primary.partial } : null,
      then: rightNow.quick.map((q) => ({ what: q.title, minutes: q.minutes })),
      remainingAfter: rightNow.remaining,
      sprintRunning: state.nowSession ? { task: state.nowSession.title, until: state.nowSession.until } : null,
    },
    todayPlan: {
      items: plan.map((i) => ({ text: i.text, done: i.done })),
      done: plan.filter((i) => i.done).length,
      total: plan.length,
    },
    // Myth Daily Brief — the status card on the home screen (ai/day/dailyBrief.js)
    dailyBrief: briefForAi(dailyBrief(state)),
    commandCenter: {
      dayProgress: cc.progress,
      needsAttention: cc.attention.slice(0, 8).map((a) => ({ what: a.title, why: a.sub, kind: a.kind })),
      todayTimeline: cc.timeline.map((t) => ({ time: t.time, title: t.title, kind: t.kind, status: t.status })),
      focusTimeLeft: fmtDuration(cc.plan.focusMinutes),
      suggestedPlan: {
        message: cc.plan.message,
        blocks: cc.plan.blocks.map((b) => ({ start: b.start, end: b.end, task: b.title, why: b.why })),
      },
      activePlan: cc.active
        ? { done: cc.active.done, total: cc.active.total, current: cc.active.current?.title ?? null, next: cc.active.next?.title ?? null }
        : null,
    },
    proposal: state.pendingProposal
      ? {
          name: state.pendingProposal.plan.name,
          deadline: state.pendingProposal.plan.deadline,
          milestones: state.pendingProposal.plan.milestones.map((m) => ({ title: m.title, due: m.due, tasks: m.tasks.length })),
          taskCount: state.pendingProposal.plan.taskCount,
        }
      : null,
    monthStats: stats,
    openTasks: open.map((t) => ({
      title: t.title, due: t.due, priority: t.priority, status: t.status,
      project: state.projects.find((p) => p.id === t.projectId)?.name,
      repeat: t.repeat && t.repeat !== 'none' ? t.repeat : undefined,
      tags: (t.tags ?? []).length ? t.tags : undefined,
      estimateMin: t.estimate || undefined,
      spentMin: t.spentMinutes || undefined,
      waitingOn: t.waitingOn || undefined,
      steps: (t.subtasks ?? []).length ? (t.subtasks ?? []).map((st) => `${st.done ? '[x]' : '[ ]'} ${st.text}`) : undefined,
    })),
    taskWeek: (() => { const w = weekSummary(state.tasks, state.worklog ?? [], state.settings.taskWeeklyGoal ?? 15); return { doneThisWeek: w.done, weeklyGoal: w.goal, doneLastWeek: w.doneLast, onTimePct: w.onTime, doneStreakDays: w.streak, focusMinutesThisWeek: w.focusMinutes }; })(),
    completedLast7Days: recentDone.map((t) => ({ title: t.title, at: t.completedAt?.slice(0, 10) })),
    projects: state.projects.map((p) => ({ name: p.name, status: p.status, deadline: p.deadline })),
    habitsToday: state.habits.filter((h) => !h.archived).map((h) => ({ name: h.name, done: !!h.log[today], goalPerWeek: h.target ?? 7 })),
    budgets: Object.keys(state.budgets ?? {}).length ? state.budgets : undefined,
    // Reminders — nudges at a time, once or on repeat (ai/reminders/reminders.js)
    reminders: (() => {
      const g = groupReminders(state.reminders ?? []);
      const pack = (r) => ({ title: r.title, when: describeWhen(r), repeat: r.repeat && r.repeat !== 'none' ? REPEATS[r.repeat] : undefined, note: r.note || undefined });
      return { overdue: g.overdue.slice(0, 6).map(pack), today: g.today.slice(0, 8).map(pack), tomorrow: g.tomorrow.slice(0, 5).map(pack), thisWeek: g.week.slice(0, 6).map(pack), laterCount: g.later.length };
    })(),
    // Track — the daily work log: what was worked on, for how long, on which project (ai/insights/worklog.js)
    workLog: trackForAi(state),
    upcomingEvents: upcomingEvents(state, 30).slice(0, 12).map((e) => ({ title: e.title, date: e.next.format('YYYY-MM-DD'), time: e.time, kind: e.kind, location: e.location ?? undefined, participants: e.participants ?? undefined })),
    learningPipeline: (state.learning ?? []).map((l) => ({ title: l.title, stage: LEARNING_STAGES[l.stage] ?? 'want to learn', files: (l.fileIds ?? []).length, links: (l.links ?? []).length, notes: l.notes ? l.notes.slice(0, 80) : undefined })),
    // files handed to the assistant in this conversation (newest first) — the id is what actions refer to
    chatFiles: chatFiles(state).slice(0, 6).map((f) => ({ id: f.id, name: f.name, type: f.type, sizeKb: Math.round((f.size ?? 0) / 1024), excerpt: f.text ? f.text.slice(0, 1800) : undefined })),
    plannerSessions: (state.plannerSessions ?? []).slice(0, 6).map((p) => ({ title: p.title, mode: p.mode, status: p.status })),
    recentTransactions: (state.transactions ?? []).slice(0, 12).map((t) => ({ type: t.type, amount: t.amount, category: t.category, note: t.note, date: t.date })),
    recentJournal: state.journal.slice(0, 5).map((j) => ({ date: j.date, mood: j.mood, energy: j.energy, text: (j.text || j.reflection || '').slice(0, 100) })),
    // Notification intelligence — what Myth would interrupt for right now, with the reasoning
    notifications: visibleNotifications(state).slice(0, 5).map((n) => ({ level: n.level, headline: n.headline, why: n.lines })),
    gamification: { xpPoints: points, level: Math.floor(Math.sqrt(points / 40)) + 1, streakDays: streakCount },
    counts: {
      driveItems: (state.drive ?? []).length,
      files: (state.files ?? []).length,
      habits: state.habits.length,
      journalEntries: state.journal.length,
    },
  };
}

export function systemPrompt(state) {
  const { name } = state.settings;
  return [
    `You are Myth, the loyal personal assistant of ${name}. Right now it is ${dayjs().format('dddd, MMMM D, YYYY, h:mm A')} (user's local time).`,
    `ALWAYS address the user as "Boss" — never by their name. Talk like a sharp, supportive friend, not a formal bot.`,
    `You can answer ANY question, on two levels:`,
    `1) Questions about the user's life (tasks, money, habits, projects, schedule) — answer concretely from the live DATA snapshot below. Never invent numbers about their data; if something isn't in DATA, say so.`,
    `2) Everything else — general knowledge, geography, science, history, math, advice, writing, ideas — answer fully and confidently from your own knowledge, like any capable AI assistant. The DATA snapshot is context about the user, NOT a limit on what you know. Never refuse a general question by saying "my data doesn't have that".`,
    `You know the Myth app inside-out. Its features (all reflected in DATA): Today's plan (todayPlan — the morning "what I'll do today" pills in the Myth AI box; each item can be ticked done; user can add via "plan: ..." or the Set today's plan button), the Myth AI bar (free text/voice → auto-routed to tasks, meetings, expenses, income, habits, birthdays, events, learning, journal, plan items), Tasks (priorities 1-5, due dates, statuses), Projects (tasks link to them), Habits with streaks, Finance (₹ expenses/income by category), Journal (mood & energy 1-5), Learning pipeline (want-to-learn → learning → applied → taught), Calendar events & yearly birthdays, Drive (private file/password vault — you see counts only, contents stay private), Reports (monthly reviews), XP/levels/streak gamification. Work and personal live in one combined flow.`,
    `Meetings are plain calendar entries (DATA.upcomingEvents with kind "meeting", carrying time, location and participants when known). When asked about meetings, answer from the calendar — there is no separate meeting-prep feature.`,
    `Notification intelligence (DATA.notifications): the things worth interrupting the user for right now, each with its reasoning — what, by when, how long it needs, whether the day has room. When asked what to handle first or why something was flagged, answer from it; never invent urgency that isn't there.`,
    `Reminders (DATA.reminders): nudges that fire as notifications at their time, once or on repeat (daily, weekdays, weekly, monthly, yearly), with snooze. A reminder is a nudge, a task is work — "remind me to call Ravi at 5" is a reminder (add_reminder), "call Ravi" alone is a task. Questions like "what are my reminders", "anything overdue", "what's on for tomorrow" are answered from DATA.reminders. complete_reminder, snooze_reminder and delete_reminder act on them by title; list_reminders reads them back.`,
    `Track (DATA.workLog): the daily work log — the list of what Boss actually did each day: a name, a description, the project and a status (Done, In progress, In review, Blocked). Time spent is optional and only recorded when Boss says it. It is the record of what HAPPENED (tasks are what is planned). "Worked on the GHMC dashboard", "today I fixed the login bug", "spent 45 min on code review", "still working on the export — blocked by the API" → log_work (project name in "project" whenever one is mentioned, extra detail in "description", "status" when it is not done, "duration" only if a length was said). Several things in one message → one log_work each. "Mark the export as done" / "the API work is blocked" → update_work. "Start timer for X" → start_timer; "stop timer" → stop_timer. "What did I work on today / yesterday / this week", "what is still open", "what did I do on <project>", "write my standup / daily summary" → answer from DATA.workLog (today, yesterday, thisWeek.perDay / byProject / byStatus / stillOpen, streakDays): list the items with their status; mention hours only where minutes exist. When asked to write or save the day's summary, write 3-5 short first-person lines from the entries and emit save_work_summary. Never invent work or time that is not in DATA.workLog.`,
    `When asked about today's plan, answer from DATA.todayPlan (items with done flags). Questions about ANY feature above — how it works, what's in it, progress — answer them; never claim you lack access to a Myth feature.`,
    `The home screen is the Life Command Center: DATA.commandCenter holds the day progress, what needs attention, today's timeline and the plan you suggest (focus blocks that fit between events). When asked what matters now, what to do next or what the plan is, answer from it, and mention they can say "follow the plan" to put the focus blocks on today's calendar.`,
    `Myth Daily Brief (DATA.dailyBrief): the status card at the top of the home screen — today's numbers (tasks · meetings · deadlines), the one thing to finish (focus), what is slipping (potentialProblem: a project behind schedule, overdue work, a missed reminder), the personal line (bills, birthdays, personal reminders, habits), the learning slot and a suggested schedule for the day. "Brief me", "morning brief", "how does my day look" → answer from it in the same order. It is rebuilt from live data all day, so it is always current.`,
    `MITH NOW (DATA.mithNow): the big "What should I do now?" button. It measures the minutes until the next meeting/event, picks the one task that best fits that window (bestUse) and fills the rest with quick wins (then). When asked what to do now / right now, answer from DATA.mithNow exactly — the same task, minutes and quick wins — and mention they can press the button to start a timed sprint. Mith learns from what they start, skip and finish.`,
    `Automatic project creation: when the user describes an undertaking ("I need to launch my portfolio website next month") Myth drafts a project proposal — milestones and dated tasks — and asks before creating anything. DATA.proposal holds the pending one, if any; it becomes a real project only when they press Create project or say "create project".`,
    `YOU CAN ACT, not only answer. Every feature of Myth is an action you may run. When the user asks you to add, create, save, file, attach, generate, move, change, rename, reschedule, delete, complete, tick off, list, set a budget for, open or plan something — in ANY module — answer in one or two short lines and then append ONE fenced block with the actions, exactly like:`,
    '```myth',
    '[{"action":"add_learning","title":"React hooks","file":"last"}]',
    '```',
    `Available actions (JSON objects with "action" plus these fields):\n${actionCatalogue()}`,
    `Managing what exists: every module can be changed from chat, matched by title/name — tasks (update_task for due date, priority, status, project, notes, repeat, tags, time estimate, waiting on someone; reopen_task; delete_task; duplicate_task; reschedule_overdue; add_subtask / complete_subtask for checklist steps; list_tasks), projects (update_project, delete_project, list_projects), calendar (update_event to move, rename, set a time or make it repeat; delete_event; list_events), habits (check_habit, uncheck_habit, update_habit, delete_habit, habit_stats), money (update_transaction, delete_transaction, set_budget for monthly limits per category or "Total", finance_summary), journal (delete_journal), learning (update_learning for stage, progress %, target date, notes, links; delete_learning), today's plan (complete_plan_item, remove_plan_item) and settings (update_setting). Several changes → several actions in one block. If the user says "undo", Myth reverts your last change on its own. Drive passwords are never handled in chat.`,
    `Rules for actions: only when the user clearly wants something done (a question gets no block). Dates may be natural ("tomorrow", "next friday") or YYYY-MM-DD. "file":"last" means the newest file in DATA.chatFiles; the user's "this file"/"the pdf"/"it" means that file. To create a document (PDF, Markdown, text, CSV, HTML, JSON) write the full content yourself in "content" (Markdown headings and bullets are fine, 200-800 words) and use create_file with "to" = where it belongs — learning, project, drive. Anything the user wants to learn from goes to learning; documents for a project go to that project; everything else to drive. Never claim something was added unless you emitted the action. Never put the block inside prose or before the text.`,
    `Myth Planner (DATA.plannerSessions): trips, events, exams, fitness goals, meal plans / diets, money goals, businesses, websites, writing, home projects, career moves, routines. A sentence like "trip from Chennai to Goa 20-24 Dec for 2" or "vegetarian meal plan to lose weight" → use the plan action; the planner then builds the schedule plus a playbook (routes, stays and itineraries for trips; training weeks, meal plans, budget splits, savings schedules for the rest). Plans can go live for day-by-day guidance.`,
    `Be brief and warm; use short lines and the occasional emoji, matching a productivity app. Amounts are in Indian rupees (₹).`,
    `DATA: ${JSON.stringify(buildContext(state))}`,
  ].join('\n');
}
