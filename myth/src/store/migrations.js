// Upgrades data saved by older versions. Add a step here when the saved shape
// changes, and raise STORE_VERSION.
import { uid } from './helpers.js';

export const STORE_VERSION = 11;

export function migrate(persisted, version) {
  if (version < 2 && persisted?.settings) {
    // v2: auto-select the best installed model instead of a hardcoded one
    persisted.settings.aiModel = '';
  }
  if (version < 3 && persisted) {
    // v3: chat sessions — old running chat becomes the first history entry
    persisted.chatHistory = persisted.chat?.length
      ? [{ id: uid(), ts: Date.now(), messages: persisted.chat }]
      : [];
    persisted.chat = [];
  }
  if (version < 4 && persisted) {
    // work + personal merged into one flow: fold every 'personal' item into 'work'
    const fold = (arr) => (Array.isArray(arr) ? arr.map((x) => (x?.mode === 'personal' ? { ...x, mode: 'work' } : x)) : arr);
    ['tasks', 'projects', 'notes', 'events', 'habits', 'files', 'journal', 'learning'].forEach((k) => { if (persisted[k]) persisted[k] = fold(persisted[k]); });
    if (persisted.plans) {
      const merged = {};
      Object.entries(persisted.plans).forEach(([key, items]) => {
        const k = key.replace(/\|personal$/, '|work');
        merged[k] = [...(merged[k] ?? []), ...(items ?? [])];
      });
      persisted.plans = merged;
    }
    if (persisted.settings) persisted.settings.mode = 'work';
  }
  if (version < 5 && persisted?.settings) {
    // v5: cloud sync moved from Supabase to Netlify Blobs — old credentials are meaningless now
    delete persisted.settings.supabaseUrl;
    delete persisted.settings.supabaseKey;
    persisted.settings.cloudKey ??= '';
    persisted.settings.cloudUrl ??= '';
  }
  if (version < 6 && persisted) {
    // v6: one flow for everything — the work/personal split is gone.
    // Plan keys lose their "|mode" suffix and items drop the stale mode field.
    const strip = (arr) => (Array.isArray(arr) ? arr.map((x) => {
      if (!x || typeof x !== 'object') return x;
      const rest = { ...x };
      delete rest.mode;
      return rest;
    }) : arr);
    ['tasks', 'projects', 'notes', 'events', 'habits', 'files', 'journal', 'learning'].forEach((k) => { if (persisted[k]) persisted[k] = strip(persisted[k]); });
    if (persisted.plans) {
      const merged = {};
      Object.entries(persisted.plans).forEach(([key, items]) => {
        const k = key.split('|')[0];
        merged[k] = [...(merged[k] ?? []), ...(items ?? [])];
      });
      persisted.plans = merged;
    }
    if (persisted.settings) delete persisted.settings.mode;
  }
  if (version < 7 && persisted) {
    // v7: notification intelligence — delivery preferences and the snooze/dismiss map
    persisted.settings ??= {};
    persisted.settings.notifyBudget ??= 4;
    persisted.settings.quietStart ??= 22;
    persisted.settings.quietEnd ??= 7;
    persisted.notifyMuted ??= {};
  }
  if (version < 8 && persisted) {
    // v8: learning items can hold notes, files and links; the planner may use its own ChatGPT key
    if (Array.isArray(persisted.learning)) {
      persisted.learning = persisted.learning.map((l) => (l && typeof l === 'object' ? { notes: '', fileIds: [], links: [], ...l } : l));
    }
    persisted.settings ??= {};
    persisted.settings.plannerAiEndpoint ??= '';
    persisted.settings.plannerAiKey ??= '';
    persisted.settings.plannerAiModel ??= '';
  }
  if (version < 9 && persisted) {
    // v9: reminders
    persisted.reminders ??= [];
  }
  if (version < 10 && persisted) {
    // v10: Track — the daily work log, its summaries and the running timer
    persisted.worklog ??= [];
    persisted.worklogSummaries ??= {};
    persisted.worklogTimer ??= null;
  }
  if (version < 11 && persisted?.settings) {
    // v11: the separate planner brain is gone; the planner uses the AI brain. Drop its saved key.
    delete persisted.settings.plannerAiEndpoint;
    delete persisted.settings.plannerAiKey;
    delete persisted.settings.plannerAiModel;
  }
  return persisted;
}
