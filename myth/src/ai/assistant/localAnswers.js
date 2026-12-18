// The offline brain: pattern-matched answers from the user's own data. No model needed.
import dayjs from 'dayjs';
import { nextOccurrence } from '../day/occurrences.js';
import { monthStats, narrative } from '../insights/insights';
import { visibleNotifications } from '../reminders/notifications.js';
import { reminderRundown } from '../reminders/reminders';
import { dailyBrief, briefText } from '../day/dailyBrief';
import { commandCenter } from '../day/commandCenter';
import { mithNow, nowText } from '../day/mithNow';
import { workRundown, timeOnProject, rangeFor, entriesOn } from '../insights/worklog';

function fmtTask(t) {
  return `${t.title}${t.due ? ` — due ${dayjs(t.due).format('MMM D')}` : ''}${t.priority >= 5 ? ' (high priority)' : ''}`;
}

export const LEARNING_STAGES = ['want to learn', 'learning', 'applied', 'taught/shared'];

// Today's-plan items (the pills in the Myth AI box).
export function todayPlanItems(state) {
  return state.plans?.[dayjs().format('YYYY-MM-DD')] ?? [];
}

// Events in the next `days`, with yearly ones (birthdays/anniversaries) rolled
// forward to their next occurrence.
export function upcomingEvents(state, days = 30) {
  const now = dayjs();
  return (state.events ?? [])
    .map((e) => ({ ...e, next: nextOccurrence(e, now, days) }))
    .filter((e) => e.next && e.next.startOf('day').diff(now.startOf('day'), 'day') <= days)
    .sort((a, b) => a.next.valueOf() - b.next.valueOf());
}

export function localAnswer(q, state) {
  const text = q.toLowerCase();
  const tasks = state.tasks;
  const open = tasks.filter((t) => t.status !== 'done');

  // "brief me" / "daily brief" / "how does my day look" — the Myth Daily Brief, as text
  if (/\b(?:daily|morning|day'?s?)\s+brief\b|\bbrief\s+me\b|\bmy\s+brief\b|how (?:does|is) (?:my|the) day (?:look|going)|what(?:'s| is) (?:my|the) day like|summar(?:y|ise|ize) (?:of )?(?:my|the) day/.test(text)) {
    return briefText(dailyBrief(state));
  }

  // "what are my reminders" / "any reminders today?" / "show reminders"
  if (/\bremind(?:er|ers)?\b/.test(text) && /\b(?:what|which|any|list|show|my|today|tomorrow|upcoming|overdue|do i have|pending)\b/.test(text) && !/^(?:please\s+)?remind me\b/.test(text)) {
    return reminderRundown(state);
  }

  // Track: "how much time did I spend on GHMC this week?" / "time on Acme last week"
  const onProject = text.match(/(?:how (?:much time|long|many hours)|time (?:spent|tracked|logged)|hours (?:spent|tracked|logged)).*?\b(?:on|for|in)\s+(?:the\s+|project\s+)?["']?(.+?)["']?\s*(?:\b(today|yesterday|this week|last week|this month|last month)\b)?\s*\??$/);
  if (onProject && !/^(?:today|yesterday|this week|last week|this month|last month|work)$/.test(onProject[1].trim())) {
    const name = onProject[1].replace(/\b(?:today|yesterday|this week|last week|this month|last month)\b/g, '').trim();
    if (name) return timeOnProject(state, name, onProject[2] ?? (text.match(/today|yesterday|this week|last week|this month|last month/)?.[0] ?? 'this week'));
  }
  // Track: "what did I work on today / yesterday / this week", "my work log", "daily summary", "time tracked today", "standup"
  if (/what (?:did|have) i (?:work(?:ed)? on|do(?:ne)?|track(?:ed)?)|\b(?:work\s*log|time\s*(?:log|sheet|tracked|tracking)|hours (?:tracked|logged|worked)|tracked (?:time|work|hours)|work(?:ing)? summary|daily (?:work )?summary|stand-?up|how (?:much|long|many hours) (?:did|have) i work(?:ed)?)\b/.test(text) && (state.worklog ?? []).length) {
    const when = text.match(/last week|this week|last month|this month|yesterday|today|\bweek\b|\bmonth\b|\d{4}-\d{2}-\d{2}|(?:on |last )?(?:mon|tues|wednes|thurs|fri|satur|sun)day/)?.[0] ?? 'today';
    const out = workRundown(state, when);
    // a single day also lists what Myth knows outside the log: finished tasks
    const r = rangeFor(when);
    if (r.from === r.to) {
      const ref = dayjs(r.from);
      const logged = entriesOn(state.worklog ?? [], r.from).map((e) => e.title.toLowerCase());
      const extra = tasks.filter((t) => t.completedAt && dayjs(t.completedAt).isSame(ref, 'day') && !logged.includes(t.title.toLowerCase()));
      if (extra.length) return `${out}\n\nAlso completed (not in the log): ${extra.map((t) => t.title).join(', ')}`;
    }
    return out;
  }

  // "what did I work on <day>" / "what did I do" — before anything is tracked: finished tasks
  const dayMatch = text.match(/what (?:did|have) i (?:work(?:ed)? on|do(?:ne)?)\s*(.*)/);
  if (dayMatch) {
    let ref = dayjs();
    if (dayMatch[1]) {
      const parsedDay = dayMatch[1].trim();
      if (parsedDay.includes('yesterday')) ref = dayjs().subtract(1, 'day');
      else if (parsedDay) {
        const d = new Date(dayjs().format('YYYY-MM-DD') + ' ' + parsedDay);
        if (!isNaN(d)) ref = dayjs(d);
      }
    }
    const done = tasks.filter((t) => t.completedAt && dayjs(t.completedAt).isSame(ref, 'day'));
    if (!done.length) return `Nothing recorded for ${ref.format('dddd, MMM D')}.`;
    return [
      `On ${ref.format('dddd, MMM D')}:`,
      ...done.map((t) => `• Completed: ${t.title}`),
    ].join('\n');
  }

  // "what should I do now?" — MITH NOW: the best use of the time until the next thing on the clock
  if (/what (?:should|do|can|could) i do (?:right )?now|what now\b|\bmith now\b|\bmyth now\b|do now\?|best use of (?:my|this) time|what to do now/.test(text)) {
    return nowText(mithNow(state)) + '\n\nTap "What should I do now?" on the home screen to start the sprint with a timer.';
  }

  // "what matters right now" / "what should I do next" — the Life Command Center
  if (/what matters|what should i (?:do|focus on|work on)|what(?:'s| is) next\b|right now|what now|command cent/.test(text)
      && !/next (?:week|month|year)/.test(text)) {
    const cc = commandCenter(state);
    const lines = [];
    if (cc.attention.length) {
      lines.push('Needs attention:');
      cc.attention.slice(0, 5).forEach((a) => lines.push(`• ${a.title} — ${a.sub}`));
    } else {
      lines.push('Nothing needs attention right now.');
    }
    lines.push('', cc.plan.message);
    if (cc.active?.remaining) {
      lines.push('', `Plan in motion — ${cc.active.done}/${cc.active.total} blocks done.`);
    } else if (cc.plan.blocks.length) {
      lines.push('', 'The plan:');
      cc.plan.blocks.forEach((b) => lines.push(`${b.start}–${b.end}  ${b.title}`));
      lines.push('', 'Say "follow the plan" and I\'ll put these on today\'s calendar.');
    }
    return lines.join('\n');
  }

  // Notification intelligence — "what should I handle today?", "anything urgent?", "why did I get that notification?"
  if (/\b(?:notifications?|alerts?|anything urgent|what'?s urgent|what should i (?:handle|do first|focus on)|what needs (?:my )?attention|why (?:did|am) i get(?:ting)?)\b/.test(text)) {
    const list = visibleNotifications(state);
    if (!list.length) return "Nothing needs an interruption right now, Boss — the day fits. I only speak up when something won't.";
    return list.slice(0, 5)
      .map((n) => `${n.level === 'act' ? '🔴' : n.level === 'plan' ? '🟠' : '⚪'} ${n.headline}\n${n.lines.map((l) => `   ${l}`).join('\n')}`)
      .join('\n\n');
  }

  // "prepare me for tomorrow's meeting" / "what meetings do I have this week" — straight from the calendar
  if (/(?:\b(?:prep(?:are)?|preparation|brief(?:ing)?|get (?:me )?ready|what do i need)\b.*\b(?:meeting|call|client|tomorrow|today|next|review|demo)\b)|\bmeeting (?:prep|brief)|^(?:prep|brief me|briefing)$|\bmeetings?\b.*\b(?:today|tomorrow|this week|coming|upcoming)\b/.test(text)) {
    const scope = /tomorrow/.test(text) ? 'tomorrow' : /today/.test(text) ? 'today' : 'week';
    const target = scope === 'tomorrow' ? dayjs().add(1, 'day') : dayjs();
    const meetings = upcomingEvents(state, scope === 'week' ? 7 : 1)
      .filter((e) => e.kind === 'meeting' && (scope === 'week' || e.next.isSame(target, 'day')));
    if (!meetings.length) return `No meetings ${scope === 'week' ? 'in the next week' : scope}, Boss. Capture one like "client meeting tomorrow 10am" and it goes straight on the calendar.`;
    return [
      `Meetings ${scope === 'week' ? 'this week' : scope}:`,
      ...meetings.map((e) => `• ${e.next.format('ddd, MMM D')}${e.time ? ` ${e.time}` : ''} — ${e.title}${e.location ? ` · ${e.location}` : ''}${e.participants ? ` · with ${e.participants}` : ''}`),
    ].join('\n');
  }

  // "what's on today's plan" / "my plan" / "plan progress" — the pill strip in the Myth AI box
  if (/(?:today'?s?|my|the)\s+plan|plan\s+(?:for\s+)?today|what(?:'s| is)\s+(?:on\s+)?(?:my\s+)?plan|plan\s+(?:progress|status|left|remaining)/.test(text)
      && !/plan (?:my )?(?:day|week|tomorrow)/.test(text)) {
    const items = todayPlanItems(state);
    if (!items.length) return `No plan set for today yet, Boss. Tell me "plan: <something>" or tap "Set today's plan" in the Myth AI box.`;
    const done = items.filter((i) => i.done);
    const pending = items.filter((i) => !i.done);
    return [
      `Today's plan — ${done.length}/${items.length} done:`,
      ...pending.map((i) => `○ ${i.text}`),
      ...done.map((i) => `✓ ${i.text}`),
      pending.length === 0 ? 'All done — great day, Boss! 🎉' : null,
    ].filter(Boolean).join('\n');
  }

  // calendar / upcoming events / birthdays
  if (/\b(?:calendar|events?|birthday|anniversar|upcoming|schedule[d]?|this week|next week)\b/.test(text)
      && !/\b(?:due|tasks?|overdue|deadline)\b/.test(text)) {
    const evs = upcomingEvents(state, /month/.test(text) ? 31 : 14);
    if (!evs.length) return 'Nothing on the calendar for the coming days. Capture one like "sister\'s birthday on Sep 2" or "team demo friday 4pm".';
    return [
      'Coming up:',
      ...evs.slice(0, 10).map((e) => `• ${e.next.format('ddd, MMM D')}${e.time ? ` ${e.time}` : ''} — ${e.title}${e.kind === 'birthday' ? ' 🎂' : e.kind === 'meeting' ? ' (meeting)' : ''}`),
    ].join('\n');
  }

  // learning pipeline
  if (/\blearn(?:ing)?\b|\bstud(?:y|ying)\b|course|pipeline/.test(text)) {
    if (!state.learning?.length) return 'Your learning pipeline is empty. Capture one like "learn Framer Motion" to start it.';
    return [
      'Learning pipeline:',
      ...state.learning.map((l) => `• ${l.title} — ${LEARNING_STAGES[l.stage] ?? 'want to learn'}`),
    ].join('\n');
  }

  // journal / mood
  if (/\bjournal\b|\bmood\b|\bdiary\b|how (?:was|is) my (?:day|week)/.test(text)) {
    const recent = state.journal.slice(0, 5);
    if (!recent.length) return 'No journal entries yet. Open Journal, or just tell me "journal: today was..."';
    return [
      'Recent journal entries:',
      ...recent.map((j) => `• ${dayjs(j.date).format('ddd, MMM D')} — mood ${j.mood}/5${j.energy ? `, energy ${j.energy}/5` : ''}${j.text ? ` — ${j.text.slice(0, 60)}` : ''}`),
    ].join('\n');
  }

  // XP / level / streak (gamification)
  if (/\bxp\b|\blevel\b|\bstreak\b|\bpoints?\b/.test(text)) {
    const { points, streakCount } = state.xp;
    const lvl = Math.floor(Math.sqrt(points / 40)) + 1;
    return `You're level ${lvl} with ${points} XP, Boss — current streak: ${streakCount} day${streakCount === 1 ? '' : 's'}. Completing tasks, habits and journaling all earn XP.`;
  }

  // "what can you do" / feature guide
  if (/what (?:can|do) you (?:do|know)|\bhelp\b$|your (?:features|capabilities)|how do (?:i|you) use/.test(text)) {
    return [
      'I have eyes on everything in Myth, Boss:',
      '• Today\'s plan — "what\'s my plan today?", "plan: review designs", "mark <item> done"',
      '• Tasks & priorities — "what\'s overdue?", "add task pay rent tomorrow"',
      '• Projects — "project progress?"',
      '• Meetings — "what meetings do I have this week?", "add meeting with client friday 3pm"',
      '• Habits & streaks — "how are my habits?"',
      '• Money — "how much did I spend this month?", "spent 250 on lunch"',
      '• Journal & mood — "how was my week?"',
      '• Calendar & birthdays — "what\'s coming up?"',
      '• Learning pipeline — "what am I learning?"',
      '• Reports — "generate my monthly report"',
      '• XP & streak — "what level am I?"',
      'Plus anything else — general questions welcome too. ✨',
    ].join('\n');
  }

  if (/priorit|focus|today|plan (?:my )?(?:day|tomorrow)/.test(text)) {
    const overdue = open.filter((t) => t.due && dayjs(t.due).isBefore(dayjs(), 'day'));
    const todayDue = open.filter((t) => t.due && dayjs(t.due).isSame(dayjs(), 'day'));
    const high = open.filter((t) => t.priority >= 4 && !overdue.includes(t) && !todayDue.includes(t));
    const picks = [...overdue, ...todayDue, ...high].slice(0, 6);
    if (!picks.length) return `Your plate is clear — a good day to pull something from the backlog or capture new goals.`;
    let n = 0;
    return [
      'Suggested priorities:',
      ...overdue.map((t) => `${++n}. Overdue — ${fmtTask(t)}`),
      ...todayDue.map((t) => `${++n}. Today — ${fmtTask(t)}`),
      ...high.slice(0, 3).map((t) => `${++n}. ${fmtTask(t)}`),
    ].join('\n');
  }

  if (/monthly (?:review|report)|month in review|generate.*report/.test(text)) {
    const stats = monthStats(state, dayjs().format('YYYY-MM-DD'));
    return narrative(stats, 'Boss').join('\n');
  }

  if (/which project|most time|project.*progress|progress.*project/.test(text)) {
    const stats = monthStats(state, dayjs().format('YYYY-MM-DD'));
    const rows = stats.projectProgress.filter((p) => p.total > 0);
    if (!rows.length) return 'No project activity yet. Create a project and link tasks to it.';
    return ['Project progress:', ...rows.map((p) => `• ${p.name}: ${p.done}/${p.total} tasks (${p.pct}%)`)].join('\n');
  }

  if (/overdue|late|pending|deadline/.test(text)) {
    const overdue = open.filter((t) => t.due && dayjs(t.due).isBefore(dayjs(), 'day'));
    const soon = open.filter((t) => t.due && dayjs(t.due).diff(dayjs(), 'day') >= 0 && dayjs(t.due).diff(dayjs(), 'day') <= 7);
    if (!overdue.length && !soon.length) return 'No overdue tasks and nothing due this week. You are ahead of the curve.';
    return [
      overdue.length ? `Overdue (${overdue.length}):` : null,
      ...overdue.map((t) => `• ${fmtTask(t)}`),
      soon.length ? `Due within 7 days:` : null,
      ...soon.map((t) => `• ${fmtTask(t)}`),
    ].filter(Boolean).join('\n');
  }

  if (/how (?:am i doing|is my (?:progress|month))|productivity/.test(text)) {
    const stats = monthStats(state, dayjs().format('YYYY-MM-DD'));
    return `This month: ${stats.completed} done / ${stats.created} created (${stats.completionRate}%), ${stats.overdue} overdue, ${stats.meetings} meetings. Ask "generate my monthly report" for the full story.`;
  }

  if (/habit|streak/.test(text)) {
    if (!state.habits.length) return 'No habits tracked yet. Type "habit: drink water" to create one.';
    const t = dayjs().format('YYYY-MM-DD');
    return ['Today\'s habits:', ...state.habits.map((h) => `• ${h.name} — ${h.log[t] ? 'done' : 'pending'}`)].join('\n');
  }

  if (/spend|expense|money|budget|finance/.test(text)) {
    const stats = monthStats(state, dayjs().format('YYYY-MM-DD'));
    if (!stats.spent && !stats.earned) return 'No transactions this month. Capture one like: "spent 250 on lunch".';
    return `This month: spent ₹${stats.spent.toLocaleString('en-IN')}, earned ₹${stats.earned.toLocaleString('en-IN')} (net ${stats.savings >= 0 ? '+' : ''}₹${stats.savings.toLocaleString('en-IN')}).${stats.expenseByCategory[0] ? ` Top category: ${stats.expenseByCategory[0].name}.` : ''}`;
  }

  return null; // not understood locally
}
