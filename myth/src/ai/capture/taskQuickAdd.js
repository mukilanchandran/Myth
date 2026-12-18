// Reads one line of quick-add text into a task:
//   "Pay rent friday #Home !5 @bills ~30m every month"
//   → title "Pay rent", due friday, project "Home", priority 5, tag "bills", 30 min, repeats monthly
// #project · !1-!5 or !high/!low · @tag · ~30m / ~1.5h · "every day|weekday|week|month|year" · a date.
import * as chrono from 'chrono-node';
import dayjs from 'dayjs';

const PRIORITY_WORDS = { urgent: 5, high: 4, medium: 3, normal: 3, low: 2, someday: 1 };
const REPEAT_WORDS = { day: 'daily', daily: 'daily', weekday: 'weekdays', weekdays: 'weekdays', week: 'weekly', weekly: 'weekly', month: 'monthly', monthly: 'monthly', year: 'yearly', yearly: 'yearly' };

/** Minutes from "30m", "1h", "1.5h", "1h30m", "90" (minutes). Null when unreadable. */
export function readMinutes(text) {
  const s = String(text ?? '').trim().toLowerCase();
  if (!s) return null;
  const m = s.match(/^(?:(\d+(?:\.\d+)?)\s*h(?:rs?|ours?)?)?\s*(?:(\d+)\s*m(?:in(?:s|utes?)?)?)?$/);
  if (m && (m[1] || m[2])) return Math.round((Number(m[1] ?? 0) * 60) + Number(m[2] ?? 0)) || null;
  return /^\d+$/.test(s) ? Number(s) : null;
}

export function fmtEstimate(min) {
  if (!min) return '';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`;
}

/** projects: [{id, name}] to match #project against (a space-free prefix is enough). */
export function readQuickAdd(raw, projects = [], now = new Date()) {
  let text = ` ${String(raw ?? '')} `;
  const out = { title: '', due: null, priority: null, projectId: null, projectName: null, tags: [], estimate: null, repeat: null };

  text = text.replace(/\s~\s?(\d+(?:\.\d+)?\s*h(?:\s*\d+\s*m)?|\d+\s*m(?:in)?|\d+)(?=\s)/i, (_, v) => { out.estimate = readMinutes(v.replace(/\s+/g, '')); return ' '; });
  text = text.replace(/\s!(\d|urgent|high|medium|normal|low|someday)(?=\s)/i, (_, v) => { out.priority = /\d/.test(v) ? Math.min(5, Math.max(1, Number(v))) : PRIORITY_WORDS[v.toLowerCase()]; return ' '; });
  text = text.replace(/\s@([\p{L}\d_-]+)/gu, (_, v) => { if (!out.tags.includes(v.toLowerCase())) out.tags.push(v.toLowerCase()); return ' '; });
  text = text.replace(/\s#(\p{L}[\p{L}\d_-]*)/u, (_, v) => {
    const key = v.toLowerCase().replace(/[-_]/g, '');
    const p = projects.find((x) => x.name.toLowerCase().replace(/[\s_-]/g, '') === key) ?? projects.find((x) => x.name.toLowerCase().replace(/[\s_-]/g, '').startsWith(key));
    if (p) { out.projectId = p.id; out.projectName = p.name; } else out.projectName = v.replace(/[-_]/g, ' ');
    return ' ';
  });
  text = text.replace(/\s(?:every|each)\s+(day|weekday|week|month|year)s?(?=\s)|\s(daily|weekly|monthly|yearly)(?=\s)/i, (_, a, b) => { out.repeat = REPEAT_WORDS[(a ?? b).toLowerCase()]; return ' '; });

  const hit = chrono.parse(text, now, { forwardDate: true })[0];
  if (hit) {
    out.due = dayjs(hit.start.date()).format('YYYY-MM-DD');
    text = text.slice(0, hit.index) + text.slice(hit.index + hit.text.length);
  }
  out.title = text.replace(/\s+(?:by|on|due|before)\s*$/i, '').replace(/\s+/g, ' ').trim();
  return out;
}
