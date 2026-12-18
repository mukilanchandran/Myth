// The whole data model: one zustand store, saved in the browser, built from slices/.
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { STORE_VERSION, migrate } from './migrations';
import { sessionSlice } from './slices/session';
import { workSlice } from './slices/work';
import { daySlice } from './slices/day';
import { filesSlice } from './slices/files';
import { lifeSlice } from './slices/life';
import { scheduleSlice } from './slices/schedule';
import { trackSlice } from './slices/track';
import { plannerSlice } from './slices/planner';
import { chatSlice } from './slices/chat';

export { uid, today } from './helpers';

export const useStore = create(
  persist(
    (set, get) => ({
      ...sessionSlice(set, get),
      ...workSlice(set, get),
      ...daySlice(set, get),
      ...filesSlice(set, get),
      ...lifeSlice(set, get),
      ...scheduleSlice(set, get),
      ...trackSlice(set, get),
      ...plannerSlice(set, get),
      ...chatSlice(set, get),
    }),
    {
      name: 'myth-db',
      version: STORE_VERSION,
      // ask for the password on every visit — auth state is session-only
      partialize: (s) => Object.fromEntries(Object.entries(s).filter(([k]) => !['authed', 'pendingProposal', 'syncState', 'syncError', 'lastSyncAt', 'syncConflict'].includes(k))),
      migrate,
    }
  )
);

// selector helpers
export const levelFromXp = (points) => Math.floor(Math.sqrt(points / 40)) + 1;
export const levelProgress = (points) => {
  const lvl = levelFromXp(points);
  const cur = 40 * (lvl - 1) ** 2;
  const next = 40 * lvl ** 2;
  return { lvl, pct: Math.round(((points - cur) / (next - cur)) * 100), next: next - points };
};
