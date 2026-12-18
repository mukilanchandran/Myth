// Tasks, projects and project proposals.
import { buildPlan, createProjectFromPlan } from '../../ai/planner/projectPlanner.js';
import dayjs from 'dayjs';
import { uid, nextRepeatDate } from '../helpers.js';

export const workSlice = (set, get) => ({
  // ---------- tasks ----------
  tasks: [],
  addTask: (t) =>
    set((s) => ({
      tasks: [
        {
          id: uid(), title: '', desc: '', projectId: null,
          priority: 3, status: 'todo', due: null, tags: [], estimate: null,
          subtasks: [], repeat: 'none', waitingOn: null, spentMinutes: 0,
          created: new Date().toISOString(), completedAt: null, ...t,
        },
        ...s.tasks,
      ],
    })),
  updateTask: (id, patch) =>
    set((s) => ({
      tasks: s.tasks.map((t) => {
        if (t.id !== id) return t;
        // remember when work actually started, so a task that stalls can be noticed
        const startedAt = patch.status === 'doing' ? (t.startedAt ?? new Date().toISOString()) : patch.status === 'todo' ? null : t.startedAt ?? null;
        return { ...t, ...patch, startedAt };
      }),
    })),
  // a repeating task, once done, comes back on its next date (fresh subtasks)
  completeTask: (id) => {
    const task = get().tasks.find((t) => t.id === id);
    if (!task || task.status === 'done') return;
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === id ? { ...t, status: 'done', completedAt: new Date().toISOString() } : t
      ),
    }));
    if (task.repeat && task.repeat !== 'none') {
      const due = nextRepeatDate(task.due, task.repeat);
      get().addTask({
        title: task.title, desc: task.desc, projectId: task.projectId, priority: task.priority,
        tags: task.tags ?? [], repeat: task.repeat, due, estimate: task.estimate ?? null,
        subtasks: (task.subtasks ?? []).map((st) => ({ ...st, id: uid(), done: false })),
      });
    }
    get().addXp('task');
  },
  addSubtask: (taskId, text) =>
    set((s) => ({
      tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: [...(t.subtasks ?? []), { id: uid(), text, done: false }] } : t)),
    })),
  toggleSubtask: (taskId, subId) =>
    set((s) => ({
      tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: (t.subtasks ?? []).map((st) => (st.id === subId ? { ...st, done: !st.done } : st)) } : t)),
    })),
  deleteSubtask: (taskId, subId) =>
    set((s) => ({
      tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: (t.subtasks ?? []).filter((st) => st.id !== subId) } : t)),
    })),
  deleteTask: (id) => set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) })),
  duplicateTask: (id) => {
    const t = get().tasks.find((x) => x.id === id);
    if (!t) return;
    get().addTask({
      title: `${t.title} (copy)`, desc: t.desc, projectId: t.projectId, priority: t.priority, due: t.due, tags: t.tags ?? [],
      estimate: t.estimate ?? null, repeat: t.repeat ?? 'none', subtasks: (t.subtasks ?? []).map((st) => ({ ...st, id: uid(), done: false })),
    });
  },
  // several tasks at once (the Tasks screen's select mode)
  updateTasks: (ids, patch) => {
    const want = new Set(ids);
    if (patch.status === 'done') { ids.forEach((id) => get().completeTask(id)); return; }
    set((s) => ({ tasks: s.tasks.map((t) => (want.has(t.id) ? { ...t, ...patch } : t)) }));
  },
  deleteTasks: (ids) => { const gone = new Set(ids); set((s) => ({ tasks: s.tasks.filter((t) => !gone.has(t.id)) })); },
  // every open task that is past its date moves to `date` (today by default); returns how many moved
  rescheduleOverdue: (date = dayjs().format('YYYY-MM-DD')) => {
    const today = dayjs().format('YYYY-MM-DD');
    const late = get().tasks.filter((t) => t.status !== 'done' && t.due && t.due < today);
    if (late.length) get().updateTasks(late.map((t) => t.id), { due: date });
    return late.length;
  },

  // ---------- projects ----------
  projects: [],
  addProject: (p) => {
    const proj = {
      id: uid(), name: 'Untitled project', desc: '',
      color: '#0D2D1C', status: 'active', deadline: null, milestones: [],
      created: new Date().toISOString(), ...p,
    };
    set((s) => ({ projects: [proj, ...s.projects] }));
    return proj;
  },
  updateProject: (id, patch) =>
    set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
  deleteProject: (id) =>
    set((s) => ({
      projects: s.projects.filter((p) => p.id !== id),
      tasks: s.tasks.map((t) => (t.projectId === id ? { ...t, projectId: null } : t)),
    })),

  // ---------- automatic project creation (see ai/planner/projectPlanner.js) ----------
  // A sentence like "I need to launch my portfolio website next month" becomes
  // a pending proposal — milestones and dated tasks — that the user reviews
  // before anything is created. Session-only (excluded from persistence).
  pendingProposal: null, // { text, intent, plan, ts }
  proposeProject: (text, intent) => {
    const plan = buildPlan(intent);
    set({ pendingProposal: { text, intent, plan, ts: Date.now() } });
    return plan;
  },
  discardProposal: () => set({ pendingProposal: null }),
  // `plan` may be the edited version from the proposal sheet; `selected` a Set of plan task ids
  createProposedProject: (plan = null, selected = null) => {
    const pending = get().pendingProposal;
    const chosen = plan ?? pending?.plan;
    if (!chosen) return null;
    const result = createProjectFromPlan(chosen, get(), selected);
    set({ pendingProposal: null });
    return result;
  },
});
