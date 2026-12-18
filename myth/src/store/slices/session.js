// Session, settings, notification mutes, XP, sync status and erase.
import dayjs from 'dayjs';
import { APP_PASSWORD, AI_MODEL } from '../../config/env';
import { lockVault } from '../../services/vault';
import { today, XP_TABLE } from '../helpers.js';
import { emptyData } from '../emptyData.js';

export const sessionSlice = (set) => ({
  // ---------- session ----------
  authed: false,
  login: (pw) => {
    if (pw === APP_PASSWORD) { set({ authed: true }); return true; }
    return false;
  },
  logout: () => { lockVault(); set({ authed: false }); },
  // passwordless entry (mobile splash) — the password is a convenience
  // lock only; on phones the home-screen icon acts as the door
  unlock: () => set({ authed: true }),

  // ---------- settings ----------
  settings: {
    name: 'Mukil',
    aiEndpoint: '',
    aiModel: AI_MODEL, // empty = auto-pick the best installed model
    aiKey: '',
    cloudKey: '', // Netlify sync key (= MYTH_SYNC_KEY on the site) — Settings → Cloud storage & sync
    cloudUrl: '', // optional Netlify site URL when the app runs elsewhere (dev server, Docker)
    notifications: true,
    notifyBudget: 4, // lock-screen notifications per day (Notification Intelligence Engine)
    quietStart: 22,  // quiet hours: nothing reaches the lock screen from here…
    quietEnd: 7,     // …until here
    seeded: false,
  },
  setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

  // ---------- notification intelligence: snoozed / dismissed ----------
  // key -> { until: ISO, fp } — see isMuted() in src/ai/reminders/notifications.js
  notifyMuted: {},
  muteNotification: (key, until, fp = null) =>
    set((s) => ({ notifyMuted: { ...s.notifyMuted, [key]: { until, fp } } })),
  unmuteNotification: (key) =>
    set((s) => { const next = { ...s.notifyMuted }; delete next[key]; return { notifyMuted: next }; }),

  // ---------- gamification ----------
  xp: { points: 0, streakCount: 0, streakLastDate: null },
  addXp: (kind) =>
    set((s) => {
      const pts = XP_TABLE[kind] ?? 2;
      const t = today();
      let { streakCount, streakLastDate } = s.xp;
      if (streakLastDate !== t) {
        streakCount = streakLastDate === dayjs().subtract(1, 'day').format('YYYY-MM-DD') ? streakCount + 1 : 1;
        streakLastDate = t;
      }
      return { xp: { points: s.xp.points + pts, streakCount, streakLastDate } };
    }),

  // ---------- cloud sync status (session-only, driven by services/cloud/autoSync.js) ----------
  syncState: 'off', // off | syncing | synced | conflict | offline | error
  syncError: null,
  lastSyncAt: null,
  syncConflict: null,
  // Empty every collection (settings and the sync key stay). With auto-sync
  // on, the empty snapshot is pushed, so every other device empties too.
  resetData: () => {
    lockVault();
    set((s) => ({
      ...emptyData(), nowSession: null, pendingProposal: null,
      settings: { ...s.settings, seeded: true, seededV2: true, seededV3: true },
    }));
  },
});
