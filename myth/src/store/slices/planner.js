// Myth Planner sessions.
import { uid } from '../helpers.js';

export const plannerSlice = (set) => ({
  // ---------- Myth Planner (trips, events, study… see ai/planner/planner.js) ----------
  // One session per plan: draft → planned → confirmed → live → done.
  plannerSessions: [],
  addPlannerSession: (s) => {
    const sess = {
      id: uid(), created: new Date().toISOString(), status: 'draft', mode: 'generic', title: '',
      input: {}, result: null, chosen: null, projectId: null, live: null, packingDone: [], chat: [], ...s,
    };
    set((st) => ({ plannerSessions: [sess, ...(st.plannerSessions ?? [])] }));
    return sess;
  },
  updatePlannerSession: (id, patch) =>
    set((st) => ({
      plannerSessions: (st.plannerSessions ?? []).map((s) => (s.id === id ? { ...s, ...(typeof patch === 'function' ? patch(s) : patch) } : s)),
    })),
  deletePlannerSession: (id) => set((st) => ({ plannerSessions: (st.plannerSessions ?? []).filter((s) => s.id !== id) })),
});
