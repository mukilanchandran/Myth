// Assistant chat and its short-lived history.
import { uid, pruneChatHistory } from '../helpers.js';

export const chatSlice = (set) => ({
  // ---------- assistant chat (sessions; history auto-deletes after 3 days) ----------
  chat: [],
  chatHistory: [], // [{ id, ts, messages: [...] }] — newest first
  pushChat: (msg) => {
    const entry = { id: uid(), ts: Date.now(), ...msg };
    set((s) => ({ chat: [...s.chat.slice(-80), entry] }));
    return entry.id;
  },
  updateChat: (id, patch) =>
    set((s) => ({ chat: s.chat.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
  clearChat: () => set({ chat: [] }),
  // Archive the current conversation (if any) and start clean.
  startNewChat: () =>
    set((s) => {
      const history = pruneChatHistory(s.chatHistory);
      if (!s.chat.length) return { chatHistory: history };
      return {
        chat: [],
        chatHistory: [{ id: uid(), ts: Date.now(), messages: s.chat }, ...history].slice(0, 30),
      };
    }),
  // Bring a past conversation back; the current one is archived first.
  loadChatSession: (id) =>
    set((s) => {
      const sess = s.chatHistory.find((h) => h.id === id);
      if (!sess) return {};
      const rest = pruneChatHistory(s.chatHistory.filter((h) => h.id !== id));
      return {
        chat: sess.messages,
        chatHistory: s.chat.length ? [{ id: uid(), ts: Date.now(), messages: s.chat }, ...rest] : rest,
      };
    }),
  deleteChatSession: (id) =>
    set((s) => ({ chatHistory: s.chatHistory.filter((h) => h.id !== id) })),
  pruneChat: () => set((s) => ({ chatHistory: pruneChatHistory(s.chatHistory) })),
});
