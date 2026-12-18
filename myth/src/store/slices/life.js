// Habits, money, journal and learning.
import { uid, today } from '../helpers.js';

export const lifeSlice = (set, get) => ({
  // ---------- habits ----------
  habits: [],
  addHabit: (h) =>
    set((s) => ({
      habits: [...s.habits, { id: uid(), name: '', icon: 'spark', target: 7, log: {}, archived: false, created: new Date().toISOString(), ...h }],
    })),
  updateHabit: (id, patch) => set((s) => ({ habits: s.habits.map((h) => (h.id === id ? { ...h, ...patch } : h)) })),
  toggleHabit: (id, date = today()) => {
    const wasDone = !!get().habits.find((h) => h.id === id)?.log[date];
    set((s) => ({
      habits: s.habits.map((h) => {
        if (h.id !== id) return h;
        const log = { ...h.log };
        if (log[date]) delete log[date]; else log[date] = true;
        return { ...h, log };
      }),
    }));
    if (!wasDone) get().addXp('habit');
  },
  deleteHabit: (id) => set((s) => ({ habits: s.habits.filter((h) => h.id !== id) })),

  // ---------- finance ----------
  transactions: [],
  addTransaction: (t) =>
    set((s) => ({
      transactions: [
        { id: uid(), type: 'expense', amount: 0, category: 'Other', note: '', date: today(), ...t },
        ...s.transactions,
      ],
    })),
  updateTransaction: (id, patch) => set((s) => ({ transactions: s.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
  deleteTransaction: (id) => set((s) => ({ transactions: s.transactions.filter((t) => t.id !== id) })),
  // monthly spending limits: { category: amount }; 'Total' caps the whole month
  budgets: {},
  setBudget: (category, amount) =>
    set((s) => {
      const budgets = { ...(s.budgets ?? {}) };
      if (amount > 0) budgets[category] = amount; else delete budgets[category];
      return { budgets };
    }),

  // ---------- journal ----------
  journal: [],
  addJournalEntry: ({ text, mood }) => {
    set((s) => ({
      journal: [
        {
          id: uid(), date: today(), ts: Date.now(), mood: mood ?? 3,
          text: text ?? '',
        },
        ...s.journal,
      ],
    }));
    get().addXp('journal');
  },
  updateJournalEntry: (id, patch) => set((s) => ({ journal: s.journal.map((j) => (j.id === id ? { ...j, ...patch } : j)) })),
  deleteJournalEntry: (id) => set((s) => ({ journal: s.journal.filter((j) => j.id !== id) })),
  upsertJournal: (entry) => {
    const d = entry.date ?? today();
    const exists = get().journal.find((j) => j.date === d);
    if (exists) {
      set((s) => ({ journal: s.journal.map((j) => (j.date === d ? { ...j, ...entry } : j)) }));
    } else {
      set((s) => ({ journal: [{ id: uid(), date: d, mood: 3, energy: 3, gratitude: '', reflection: '', wins: '', ...entry }, ...s.journal] }));
      get().addXp('journal');
    }
  },

  // ---------- learning pipeline ----------
  // stages: 0 want-to-learn, 1 learning, 2 applied, 3 taught/shared
  // an item may carry notes, attached files (ids in `files`) and links —
  // the assistant fills these when you hand it a PDF or ask for a study sheet
  learning: [],
  addLearning: (titleOrItem) => {
    const extra = typeof titleOrItem === 'string' ? { title: titleOrItem } : titleOrItem ?? {};
    const item = { id: uid(), title: '', stage: 0, notes: '', fileIds: [], links: [], progress: 0, targetDate: null, created: new Date().toISOString(), ...extra };
    set((s) => ({ learning: [...s.learning, item] }));
    return item;
  },
  updateLearning: (id, patch) =>
    set((s) => ({ learning: s.learning.map((l) => (l.id === id ? { ...l, ...patch } : l)) })),
  attachToLearning: (id, fileId) =>
    set((s) => ({
      learning: s.learning.map((l) => (l.id === id && !(l.fileIds ?? []).includes(fileId) ? { ...l, fileIds: [...(l.fileIds ?? []), fileId] } : l)),
      files: s.files.map((f) => (f.id === fileId ? { ...f, learningId: id } : f)),
    })),
  moveLearning: (id, dir) =>
    set((s) => ({
      learning: s.learning.map((l) =>
        l.id === id ? { ...l, stage: Math.max(0, Math.min(3, l.stage + dir)) } : l
      ),
    })),
  deleteLearning: (id) => set((s) => ({ learning: s.learning.filter((l) => l.id !== id) })),
});
