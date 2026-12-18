// What "nothing saved yet" looks like, for every collection. "Reset everything"
// uses it, so a collection missing here would survive an erase: tests/erase.test.mjs
// checks this list against what cloud sync carries.
import { emptyLearn } from '../ai/day/mithNow.js';

export const emptyData = () => ({
  tasks: [], projects: [], notes: [], files: [], drive: [], habits: [], transactions: [], budgets: {}, journal: [],
  plans: {}, learning: [], events: [], reminders: [], plannerSessions: [], chat: [], chatHistory: [],
  worklog: [], worklogSummaries: {}, worklogTimer: null, notifyMuted: {}, nowLearn: emptyLearn(),
  xp: { points: 0, streakCount: 0, streakLastDate: null },
});
