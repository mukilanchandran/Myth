// One-off texts and second opinions the model writes for other screens. All of
// them degrade to a rule-based result when no model answers.
import dayjs from 'dayjs';
import { streamChat } from './llm';
import { nowBrief } from '../day/mithNow';
import { normalizeAiPlan, TEMPLATES } from '../planner/projectPlanner';
import { entriesOn, projectName, fmtMinutes, statusOf, WORK_STATUSES } from '../insights/worklog';
import { APP_NAME } from '../../config/env';
import { aiFailureReason, resolveAI } from './connection';

// AI-written month-in-review, streamed. Returns null when no model is reachable.
export async function aiMonthReview(stats, state, onToken) {
  const ai = await resolveAI(state);
  if (!ai.ok) return null;
  const text = await streamChat({
    endpoint: ai.endpoint, model: ai.model, apiKey: ai.apiKey, onToken,
    messages: [
      {
        role: 'system',
        content: `You are Myth, the personal life-OS of ${state.settings.name}. Address the reader only as "Boss". Write warm, concrete, honest reviews. Plain text only — no markdown symbols, no emojis, no headers.`,
      },
      {
        role: 'user',
        content: `Write my month-in-review for ${stats.month} in 6-9 short lines. Cover: what got done, what lagged, one pattern you notice, and end with 2-3 concrete focus points for next month. Amounts are Indian rupees. Data: ${JSON.stringify(stats)}`,
      },
    ],
  });
  return text ? { text, model: ai.model } : null;
}

// Rephrase the Command Center's recommendation in Myth's voice. The facts —
// which tasks, in what order, for how long — come from the rule-based plan;
// the model only changes the wording. Null when no model is reachable.
export async function aiPlanMessage(plan, state) {
  try {
    const ai = await resolveAI(state);
    if (!ai.ok || !plan.blocks.length) return null;
    const text = await streamChat({
      endpoint: ai.endpoint, model: ai.model, apiKey: ai.apiKey, temperature: 0.7,
      messages: [
        {
          role: 'system',
          content: `You are ${APP_NAME}, Boss's personal assistant. Reply with plain text only: at most two short sentences, max 40 words, no emojis, no markdown, no clock times. Say "Boss" at most once. Keep every fact — task names, their order and durations.`,
        },
        {
          role: 'user',
          content: `Rewrite this recommendation in your own words: "${plan.message}". The plan in order: ${plan.blocks.map((b) => `${b.title} (${b.minutes} min, ${b.why})`).join('; ')}.`,
        },
      ],
    });
    const clean = text?.replace(/^["'\s]+|["'\s]+$/g, '').replace(/\s+/g, ' ');
    return clean && clean.length > 20 && clean.length < 320 ? clean : null;
  } catch {
    return null;
  }
}

// MITH NOW, second opinion. The rule-based engine has already chosen; the model
// sees the same window, the pick and the alternatives and may (a) keep it or
// swap in an alternative that genuinely fits better and (b) write one short
// line explaining the call in Myth's voice. Anything outside the candidate
// list is ignored, so the model can steer but never invent work. Null when no
// model is reachable, slow (>12 s) or returns junk — the rule-based answer stays.
export async function aiMithNow(result, state) {
  try {
    const ai = await resolveAI(state);
    if (!ai.ok || (!result.primary && !result.quick.length)) return null;
    const brief = nowBrief(result);
    const text = await Promise.race([
      streamChat({
        endpoint: ai.endpoint, model: ai.model, apiKey: ai.apiKey, temperature: 0.4,
        messages: [
          {
            role: 'system',
            content: `You are ${APP_NAME}, Boss's personal assistant, giving real-time decision support. It is ${dayjs().format('dddd h:mm A')}. Reply with ONLY a JSON object, no prose, no markdown fences: {"pick":"<task id>","note":"<one sentence, max 28 words, plain text, no emojis, says 'Boss' at most once>"}. "pick" must be the id of the recommended task or one of the alternatives — choose an alternative only if it clearly fits the minutes available better or is more urgent. The note explains why this is the best use of the time and, if there are quick wins, how the remaining minutes get used. Never mention ids.`,
          },
          { role: 'user', content: `Decision brief: ${JSON.stringify(brief)}` },
        ],
      }),
      new Promise((resolve) => setTimeout(() => resolve(null), 12000)),
    ]);
    const json = text?.match(/\{[\s\S]*\}/)?.[0];
    if (!json) return null;
    const parsed = JSON.parse(json);
    const valid = new Set([result.primary?.id, ...result.alternatives.map((a) => a.id)].filter(Boolean));
    const pick = valid.has(parsed.pick) ? parsed.pick : result.primary?.id ?? null;
    const note = String(parsed.note ?? '').replace(/\s+/g, ' ').trim();
    return { pick, note: note.length > 12 && note.length < 260 ? note : null, model: ai.model };
  } catch {
    return null;
  }
}

// Tailor a project template to the user's own sentence. Returns milestone
// templates (validated by normalizeAiPlan) or null — the built-in template
// stays when the model is slow, offline or returns junk. Never throws.
export async function aiProjectPlan(intent, state) {
  try {
    const ai = await resolveAI(state);
    if (!ai.ok) return null;
    const tpl = TEMPLATES[intent.template] ?? TEMPLATES.generic;
    const text = await Promise.race([
      streamChat({
        endpoint: ai.endpoint, model: ai.model, apiKey: ai.apiKey, temperature: 0.4,
        messages: [
          {
            role: 'system',
            content: 'You plan projects. Reply with ONLY a JSON object, no prose, no markdown fences: {"milestones":[{"title":"...","tasks":["...","..."]}]}. 5-7 milestones in chronological order, 3-5 short imperative tasks each, at most 30 tasks in total. Be specific to this project — no generic filler.',
          },
          {
            role: 'user',
            content: `Project: "${intent.name}". The person said: "${intent.text}". Deadline: ${intent.deadline}. A default "${tpl.label}" plan would be: ${tpl.milestones.map((m) => m.title).join(' → ')}. Tailor the milestones and tasks to this specific project.`,
          },
        ],
      }),
      new Promise((resolve) => setTimeout(() => resolve(null), 15000)),
    ]);
    const json = text?.match(/\{[\s\S]*\}/)?.[0];
    return json ? normalizeAiPlan(JSON.parse(json)) : null;
  } catch {
    return null;
  }
}

// Track: have the model write the day's summary from the log entries (the
// "Write with Myth AI" button). Returns the text, or null when no model answers —
// the panel then keeps the automatic summary. Returns { text } or { reason }.
export async function writeWorkSummary(store, date) {
  const state = store.getState();
  const entries = entriesOn(state.worklog ?? [], date);
  if (!entries.length) return { reason: 'nothing logged this day' };
  try {
    const ai = await resolveAI(state);
    if (!ai.ok) return { reason: 'no AI model is reachable — check Settings → AI brain' };
    const rows = entries.map((e) => ({ what: e.title, description: e.note || undefined, project: projectName(e, state.projects) || undefined, status: WORK_STATUSES[statusOf(e)].label, spent: e.minutes > 0 ? fmtMinutes(e.minutes) : undefined }));
    const text = await streamChat({
      endpoint: ai.endpoint, model: ai.model, apiKey: ai.apiKey, temperature: 0.4,
      messages: [
        { role: 'system', content: 'You write a concise end-of-day work summary from a log of what a person did that day, in the first person, for the person who did the work. 3 to 5 short plain-text lines: what got done (group by project, name the projects), what is still in progress, in review or blocked, and one line on what to pick up next if the log hints at it. Mention time only if the log records it. No markdown, no headings, no bullet symbols other than "•", no preamble, no sign-off. Never invent work that is not in the log.' },
        { role: 'user', content: `Date: ${dayjs(date).format('dddd, MMMM D, YYYY')}\nLog: ${JSON.stringify(rows)}` },
      ],
    });
    return text?.trim() ? { text: text.trim() } : { reason: 'the model sent an empty answer' };
  } catch (e) {
    return { reason: aiFailureReason(e, state) };
  }
}
