// Myth Assistant — answers questions about your data.
// 1) A local intelligence layer works fully offline (pattern-matched intents over the dataset).
// 2) An LLM streams answers grounded in the user's live data. Works with free cloud
//    providers (LLM7, Groq, OpenRouter, Gemini — pick one in Settings → AI brain) or
//    any custom OpenAI-compatible endpoint.
// The pieces: localAnswers.js (1), prompt.js + connection.js (2), writers.js (texts for other screens).
import * as chrono from 'chrono-node';
import dayjs from 'dayjs';
import { parseCapture, parseMulti, executeCapture } from '../capture/parser';
import { describeWhen } from '../reminders/reminders';
import { streamChat } from './llm';
import { commandCenter } from '../day/commandCenter';
import { detectProjectIntent, describePlan } from '../planner/projectPlanner';
import { parseActions, visibleText, runActions, localActionIntent, ACTIONS } from './actions';
import { looksLikeWorkLog, statusOf } from '../insights/worklog';
import { useUI } from '../../store/useUI';
import { sharesPassword } from '../../services/vault';
import { DATA_KEYS } from '../../services/cloud/autoSync';
import { putBlob, getBlob } from '../../store/fileStore';
import { todayPlanItems, localAnswer } from './localAnswers';
import { chatFiles, systemPrompt } from './prompt';
import { aiFailureReason, resolveAI } from './connection';

// Clear question phrasing — never a capture, always an answer.
const QUESTION = /^(?:(?:what|how|which|when|who|why|where)(?:'?s|'?re)?|can|could|should|would|is|are|am|do|does|did|tell|explain|show|hi|hey|hello|thanks|thank)\b|^(?:prep(?:are)?\s+me|brief\s+me|get\s+me\s+ready)\b|\?$/i;

// Captures the parser is sure about ("spent 250 on lunch", "habit: read",
// "meeting with Ravi tomorrow 10am"). A plain sentence that would only become a
// task is left to the model, which may decide it is a question, an action or chat.
const SURE_KINDS = new Set(['expense', 'income', 'habit', 'journal', 'birthday', 'meeting', 'event', 'reminder', 'worklog', 'learning', 'plan', 'project']);
function sureCaptures(text, state) {
  if (QUESTION.test(text)) return null;
  const items = parseMulti(text, state.projects);
  return items.length && items.every((i) => SURE_KINDS.has(i.kind)) ? items : null;
}
// Offline: anything that is not a question is filed through the capture engine.
function offlineCaptures(text, state) {
  if (QUESTION.test(text)) return null;
  const items = parseMulti(text, state.projects);
  return items.length ? items : null;
}
const fileAll = (items, store) => items.map((i) => `✅ ${executeCapture(i, store)}`).join('\n');

// Open-source LLM bridge (OpenAI-compatible). Streams tokens through onToken.
export async function llmAnswer(q, state, onToken, history = [], files = []) {
  const ai = await resolveAI(state);
  if (!ai.ok) return null;
  const withFiles = (m) => (m.files?.length ? `${m.text}\n[attached: ${m.files.map((f) => `${f.name} (id ${f.id})`).join(', ')}]` : m.text);
  const recent = history.slice(-8).map((m) => ({ role: m.role === 'ai' ? 'assistant' : 'user', content: withFiles(m) }));
  const fresh = files.filter((f) => !history.some((m) => (m.files ?? []).some((x) => x.id === f.id)));
  const text = await streamChat({
    endpoint: ai.endpoint, model: ai.model, apiKey: ai.apiKey, onToken,
    messages: [
      { role: 'system', content: systemPrompt(state) },
      ...recent,
      { role: 'user', content: fresh.length ? `${q}\n[attached now: ${fresh.map((f) => `${f.name} (id ${f.id})`).join(', ')}]` : q },
    ],
  });
  return text || null;
}

// Everything an action may need: the store, the files in this chat, blob
// storage, navigation, and a way to have the model write a document.
function actionContext(store, files) {
  const ui = useUI.getState();
  return {
    store, files, putBlob, getBlob,
    ui: { setPanel: ui.setPanel, setPlannerFocus: ui.setPlannerFocus, showPlannerInline: ui.showPlannerInline },
    write: async (prompt) => {
      const ai = await resolveAI(store.getState());
      if (!ai.ok) return null;
      return streamChat({
        endpoint: ai.endpoint, model: ai.model, apiKey: ai.apiKey, temperature: 0.5,
        messages: [
          { role: 'system', content: 'You write clear, well-structured documents for a personal knowledge base. Output ONLY the document body in Markdown — no preamble, no closing line.' },
          { role: 'user', content: prompt },
        ],
      });
    },
  };
}

// opts.files: files attached to this message — [{ id, name, type, size, text? }], already stored.
// "undo": the chat can change anything, so the last change it made can be taken back.
// Everything Myth keeps except the conversation itself and settings.
const UNDO_KEYS = DATA_KEYS.filter((k) => !['chat', 'chatHistory', 'settings'].includes(k));
let lastChange = null; // { before: {key: value}, at }
const UNDO = /^(?:please\s+)?(?:undo|revert|take\s+(?:that|it)\s+back|cancel\s+(?:that|the\s+last(?:\s+change)?))(?:\s+(?:that|it|the\s+last(?:\s+change)?|last\s+change))?\s*[.!]?$/i;

export async function askAssistant(q, store, onToken, opts = {}) {
  if (UNDO.test(q.trim())) {
    if (!lastChange) return "Nothing to undo, Boss — I haven't changed anything yet in this session.";
    store.setState(lastChange.before);
    lastChange = null;
    return 'Undone ↩️ — everything is back the way it was before my last change.';
  }
  const before = Object.fromEntries(UNDO_KEYS.map((k) => [k, store.getState()[k]]));
  const answer = await answerAndAct(q, store, onToken, opts);
  const after = store.getState();
  if (UNDO_KEYS.some((k) => after[k] !== before[k])) lastChange = { before, at: Date.now() };
  return answer;
}

async function answerAndAct(q, store, onToken, opts = {}) {
  const state = store.getState();
  const trimmed = q.trim();

  // a password in chat would go to the AI and sit in the synced chat: drop it, open the vault instead
  if (sharesPassword(trimmed)) {
    const sent = [...state.chat].reverse().find((m) => m.role === 'user' && m.text === q);
    if (sent) state.updateChat(sent.id, { text: '(message with a password, removed)' });
    useUI.getState().setPanel('drive');
    return "Boss, I don't take passwords in chat, because chats go to the AI and sync. I removed that message and opened Drive: tap Password there and it is saved encrypted.";
  }

  const files = chatFiles(state, opts.files ?? []);
  const ctx = actionContext(store, files);

  // "add this pdf to learning", "create a study sheet on X and save it to learning" — routed without a model
  const acted = await localActionIntent(trimmed, ctx);
  if (acted) return acted;

  // ---- automatic project creation ----
  // "create project" / "yes" confirms the pending proposal; "discard the proposal" drops it;
  // a sentence that describes an undertaking drafts a new one (nothing is created yet).
  if (state.pendingProposal) {
    if (/^(?:create|make|confirm|approve|build|go ahead with)\s+(?:the\s+|this\s+|that\s+|it\s+)?(?:project|plan|proposal)?\s*[.!]?$/i.test(trimmed) || /^(?:yes|ok|okay|sure|confirm|go ahead|do it|create it|make it|approve)[.!]?$/i.test(trimmed)) {
      const res = state.createProposedProject();
      return `Created "${res.project.name}", Boss ✅ — ${res.milestoneCount} milestones and ${res.taskCount} tasks, deadline ${dayjs(res.project.deadline).format('ddd, MMM D')}. It's in Projects; the first tasks are already on your list.`;
    }
    if (/^(?:discard|cancel|drop|forget|scrap|no|not now|never mind)\b/i.test(trimmed) && /\b(?:proposal|project|plan|it|now|mind)\b|^no$/i.test(trimmed)) {
      state.discardProposal();
      return 'Proposal discarded — nothing was created, Boss.';
    }
  }
  // "remind me to …" / "don't forget to …" — a reminder, without a model
  if (/^(?:please\s+)?(?:remind\s+me\b|don'?t\s+(?:let me\s+)?forget\b|reminder[:\-\s])/i.test(trimmed)) {
    const parsed = parseCapture(trimmed, state.projects);
    if (parsed?.kind === 'reminder') return `${executeCapture(parsed, store)} ✅`;
  }
  // Track, without a model: "start timer for GHMC api" / "start tracking …" / "stop timer" / "discard timer"
  const timerStart = trimmed.match(/^(?:please\s+)?(?:start|begin|run)\s+(?:a\s+|the\s+|my\s+)?(?:work\s+)?(?:timer|tracking|tracker|clock)\s*(?:(?:for|on)\b|:|-)?\s*(.*)$/i) ?? trimmed.match(/^(?:please\s+)?(?:track|time)\s+(?:me\s+)?(?:working\s+)?on\s+(.+)$/i);
  if (timerStart) {
    const title = timerStart[1].replace(/[.!]+$/, '').trim();
    if (!title) return 'What are you working on, Boss? Say "start timer for <what>".';
    return `✅ ${await ACTIONS.start_timer.run({ title }, ctx)} ⏱`;
  }
  if (/^(?:please\s+)?(?:stop|end|finish|pause)\s+(?:the\s+|my\s+)?(?:work\s+)?(?:timer|tracking|tracker|clock)\b/i.test(trimmed)) return `✅ ${await ACTIONS.stop_timer.run({}, ctx)}`;
  if (/^(?:please\s+)?(?:discard|cancel|drop|reset)\s+(?:the\s+|my\s+)?(?:work\s+)?(?:timer|tracking|tracker)\b/i.test(trimmed)) {
    if (!state.worklogTimer) return 'No timer is running, Boss.';
    state.stopWorkTimer({ discard: true });
    return 'Timer discarded — nothing was logged.';
  }
  // "worked on GHMC dashboard for 2h" / "log work: …" — a work log, without a model
  if (looksLikeWorkLog(trimmed)) {
    const items = parseMulti(trimmed, state.projects);
    if (items.length && items.every((i) => i.kind === 'worklog')) return fileAll(items, store);
  }
  // "snooze <reminder> [for 1 hour / until tomorrow 9am]"
  const snooze = trimmed.match(/^snooze\s+(?:the\s+)?(?:reminder\s+)?(.+?)(?:\s+(?:for|until|till|to)\s+(.+))?\s*$/i);
  if (snooze) {
    const phrase = snooze[1].trim().toLowerCase();
    const r = (state.reminders ?? []).find((x) => !x.done && x.title.toLowerCase().includes(phrase));
    if (r) {
      const when = snooze[2] ? chrono.parseDate(snooze[2], new Date(), { forwardDate: true }) : null;
      const until = dayjs(when ?? dayjs().add(1, 'hour').toDate());
      state.snoozeReminder(r.id, until.toISOString());
      return `"${r.title}" snoozed until ${until.isSame(dayjs(), 'day') ? until.format('HH:mm') : until.format('ddd, MMM D HH:mm')} ⏰`;
    }
  }

  const projectIntent = detectProjectIntent(q);
  if (projectIntent) {
    const plan = state.proposeProject(q, projectIntent);
    return describePlan(plan);
  }

  // "add <thing> to today's plan" / "put <thing> on my plan"
  const planAdd = q.match(/^(?:add|put)\s+(.+?)\s+(?:to|on|in)\s+(?:my\s+|the\s+)?(?:today'?s?\s+)?plan\s*$/i);
  if (planAdd) {
    state.addPlanItems([planAdd[1].trim()]);
    return `Added to today's plan, Boss ✅ — "${planAdd[1].trim()}"`;
  }

  // "plan: review designs" — direct plan capture
  if (/^(?:plan|today'?s?\s+plan|my\s+plan)[:\-]/i.test(q.trim())) {
    const parsed = parseCapture(q, state.projects);
    if (parsed) return executeCapture(parsed, store);
  }

  // "mark <item> done" / "complete <item>" — ticks a plan pill or completes a matching task
  const markDone = q.match(/^(?:mark|tick|check(?:\s+off)?|complete|finish|done)\s+(.+?)(?:\s+(?:as\s+)?(?:done|complete[d]?))?\s*$/i);
  if (markDone && !/^(?:done|complete|finish)$/i.test(markDone[1])) {
    const phrase = markDone[1].replace(/\s+(?:in|on|from)\s+(?:my\s+|the\s+|today'?s?\s+)?plan$/i, '').trim().toLowerCase();
    const planItem = todayPlanItems(state).find((i) => !i.done && i.text.toLowerCase().includes(phrase));
    if (planItem) {
      state.togglePlanItem(planItem.id);
      const left = todayPlanItems(store.getState()).filter((i) => !i.done).length;
      return `"${planItem.text}" ticked off today's plan ✅${left ? ` — ${left} to go.` : ' — that was the last one. All done today, Boss! 🎉'}`;
    }
    const task = state.tasks.find((t) => t.status !== 'done' && t.title.toLowerCase().includes(phrase));
    if (task) {
      state.completeTask(task.id);
      return `Task "${task.title}" marked done ✅`;
    }
    const reminder = (state.reminders ?? []).find((r) => !r.done && r.title.toLowerCase().includes(phrase.replace(/^(?:the\s+)?reminder\s+/, '')));
    if (reminder) {
      state.completeReminder(reminder.id);
      const repeating = reminder.repeat && reminder.repeat !== 'none';
      return `Reminder "${reminder.title}" done ✅${repeating ? ` — next one ${describeWhen(store.getState().reminders.find((r) => r.id === reminder.id)).toLowerCase()}.` : ''}`;
    }
    // Track: a logged item that was still in progress / in review / blocked
    const work = (state.worklog ?? []).find((w) => statusOf(w) !== 'done' && w.title.toLowerCase().includes(phrase));
    if (work) {
      state.updateWorkLog(work.id, { status: 'done' });
      return `"${work.title}" marked done in Track ✅`;
    }
  }

  // "follow the plan" / "apply your plan" — put the Command Center's focus blocks on today's calendar
  if (/^(?:follow|apply|accept|go with|set|start)\s+(?:the\s+|your\s+|my\s+|myth'?s?\s+|mith'?s?\s+|today'?s?\s+)?plan\b/i.test(q.trim())) {
    const cc = commandCenter(state);
    if (!cc.plan.blocks.length) {
      if (cc.active?.remaining) return `The plan is already on today's calendar, Boss — ${cc.active.remaining} block${cc.active.remaining === 1 ? '' : 's'} to go.`;
      return `Nothing to schedule right now, Boss. ${cc.plan.message}`;
    }
    state.applyPlan(cc.plan.blocks);
    return [
      `Plan set, Boss ✅ — ${cc.plan.blocks.length} focus block${cc.plan.blocks.length === 1 ? '' : 's'} on today's calendar:`,
      ...cc.plan.blocks.map((b) => `${b.start}–${b.end}  ${b.title}`),
    ].join('\n');
  }
  if (/^(?:clear|cancel|drop|remove)\s+(?:the\s+|my\s+|today'?s?\s+)?(?:plan|focus blocks?)\b/i.test(q.trim())) {
    state.clearFocusBlocks();
    return "Today's focus blocks are cleared, Boss. Ask \"what matters now\" whenever you want a fresh plan.";
  }

  // If the message looks like a capture command, capture it.
  if (/^(add|create|new)\s+(task|habit|meeting|project|event|expense|income|learning|journal)\b/i.test(q)) {
    const cleaned = q.replace(/^(add|create|new)\s+/i, '');
    const parsed = parseCapture(cleaned, state.projects);
    if (parsed) return executeCapture(parsed, store);
  }

  // clearly-marked captures are filed at once — no model, no waiting
  const sure = sureCaptures(trimmed, state);
  if (sure) return fileAll(sure, store);

  const local = localAnswer(q, state);
  // Prefer the LLM (configured endpoint, or the free default); fall back to the local brain.
  // The model's action block is hidden while streaming and executed once the answer is complete.
  try {
    const raw = await llmAnswer(q, state, onToken ? (t) => onToken(visibleText(t)) : null, state.chat, files);
    if (raw) {
      const { text, actions } = parseActions(raw);
      if (!actions.length) return text || raw;
      const lines = await runActions(actions, ctx);
      return [text, ...lines].filter(Boolean).join('\n');
    }
  } catch (e) {
    // say what actually happened — a busy free tier is not "unreachable"
    const why = aiFailureReason(e, state);
    if (local) return `${local}\n\n(⚠ ${why} — answered locally)`;
    const captured = offlineCaptures(trimmed, state);
    if (captured) return `${fileAll(captured, store)}\n\n(⚠ ${why} — filed by the capture engine)`;
    return `⚠ Boss, ${why}.\nMeanwhile I can answer about tasks, priorities, reports, habits, reminders, expenses and your work log offline.`;
  }
  if (local) return local;
  const captured = offlineCaptures(trimmed, state);
  if (captured) return `${fileAll(captured, store)}\n\n(⚠ AI model offline — filed by the capture engine)`;
  return `Boss, I can answer things like:\n• "What are my priorities today?"\n• "Generate my monthly report"\n• "What's overdue?"\n• "How much did I spend this month?"\n\nMy AI brain seems offline right now (I normally connect to a free AI automatically). Check your internet, or pick a provider in Settings → AI brain. ✨`;
}
