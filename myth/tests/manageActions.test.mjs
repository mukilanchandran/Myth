// The chat can change, delete, tick off and list what is in every module.
// Runs the real actions against the real store slices.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import dayjs from 'dayjs';
import { createStore } from 'zustand/vanilla';
import { ACTIONS, runActions } from '../src/ai/assistant/actions.js';
import { workSlice } from '../src/store/slices/work.js';
import { lifeSlice } from '../src/store/slices/life.js';
import { scheduleSlice } from '../src/store/slices/schedule.js';
import { daySlice } from '../src/store/slices/day.js';
import { occursOn, nextOccurrence } from '../src/ai/day/occurrences.js';
import { nextRepeatDate } from '../src/store/helpers.js';

const TODAY = dayjs().format('YYYY-MM-DD');
const makeStore = () => createStore((set, get) => ({
  ...workSlice(set, get), ...lifeSlice(set, get), ...scheduleSlice(set, get), ...daySlice(set, get),
  files: [], settings: { name: 'Test' },
  addXp: () => {}, setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
}));
const run = async (store, ...actions) => (await runActions(actions, { store })).join('\n');

test('every manage action is in the registry the chat uses', () => {
  for (const name of ['update_task', 'delete_task', 'reopen_task', 'add_subtask', 'complete_subtask', 'list_tasks', 'update_project', 'delete_project', 'list_projects', 'update_event', 'delete_event', 'list_events', 'check_habit', 'uncheck_habit', 'update_habit', 'delete_habit', 'habit_stats', 'update_transaction', 'delete_transaction', 'set_budget', 'finance_summary', 'delete_journal', 'update_learning', 'delete_learning', 'complete_plan_item', 'remove_plan_item', 'update_setting']) {
    assert.ok(ACTIONS[name], `${name} missing`);
  }
});

test('tasks: change, steps, finish, reopen, delete', async () => {
  const store = makeStore();
  store.getState().addTask({ title: 'Send invoice' });
  let out = await run(store, { action: 'update_task', title: 'invoice', due: TODAY, priority: 5, status: 'doing' });
  assert.match(out, /✅ "Send invoice"/);
  let t = store.getState().tasks[0];
  assert.equal(t.due, TODAY); assert.equal(t.priority, 5); assert.equal(t.status, 'doing');
  await run(store, { action: 'add_subtask', task: 'invoice', text: ['Export PDF', 'Email client'] });
  assert.equal(store.getState().tasks[0].subtasks.length, 2);
  out = await run(store, { action: 'complete_subtask', task: 'invoice', text: 'export' });
  assert.match(out, /1 step left/);
  await run(store, { action: 'update_task', title: 'invoice', status: 'done' });
  assert.equal(store.getState().tasks[0].status, 'done');
  await run(store, { action: 'reopen_task', title: 'invoice' });
  assert.equal(store.getState().tasks[0].status, 'todo');
  out = await run(store, { action: 'list_tasks', filter: 'today' });
  assert.match(out, /Send invoice/);
  await run(store, { action: 'delete_task', title: 'Send invoice' });
  assert.equal(store.getState().tasks.length, 0);
  assert.match(await run(store, { action: 'delete_task', title: 'nothing' }), /No task matches/);
});

test('a repeating task comes back on its next date when finished', () => {
  const store = makeStore();
  store.getState().addTask({ title: 'Pay rent', due: TODAY, repeat: 'monthly', subtasks: [{ id: 's', text: 'Transfer', done: true }] });
  store.getState().completeTask(store.getState().tasks[0].id);
  const [next, done] = store.getState().tasks;
  assert.equal(done.status, 'done');
  assert.equal(next.status, 'todo');
  assert.equal(next.due, dayjs(TODAY).add(1, 'month').format('YYYY-MM-DD'));
  assert.equal(next.subtasks[0].done, false);
  assert.equal(nextRepeatDate('2026-12-31', 'monthly') >= '2027-01-01', true);
});

test('calendar: move an event, make it repeat, list it, delete it', async () => {
  const store = makeStore();
  store.getState().addEvent({ title: 'Team sync', date: TODAY, time: '10:00', kind: 'meeting' });
  const nextWeek = dayjs().add(7, 'day').format('YYYY-MM-DD');
  await run(store, { action: 'update_event', title: 'team sync', newDate: nextWeek, time: '3pm', repeat: 'weekly' });
  const e = store.getState().events[0];
  assert.equal(e.date, nextWeek); assert.equal(e.time, '15:00'); assert.equal(e.repeat, 'weekly');
  assert.ok(occursOn(e, dayjs(nextWeek).add(14, 'day')));
  assert.ok(!occursOn(e, dayjs(nextWeek).add(15, 'day')));
  assert.ok(!occursOn(e, TODAY), 'a repeat does not start before its first date');
  assert.equal(nextOccurrence(e).format('YYYY-MM-DD'), nextWeek);
  assert.match(await run(store, { action: 'list_events', days: 8 }), /Team sync/);
  await run(store, { action: 'delete_event', title: 'team sync' });
  assert.equal(store.getState().events.length, 0);
});

test('habits: check, uncheck, goal, archive, stats', async () => {
  const store = makeStore();
  store.getState().addHabit({ name: 'Walk' });
  assert.match(await run(store, { action: 'check_habit', name: 'walk' }), /1-day streak/);
  assert.match(await run(store, { action: 'check_habit', name: 'walk' }), /already done today/);
  await run(store, { action: 'update_habit', name: 'walk', target: 5, archived: true });
  assert.equal(store.getState().habits[0].target, 5);
  assert.equal(store.getState().habits[0].archived, true);
  await run(store, { action: 'uncheck_habit', name: 'walk' });
  assert.equal(store.getState().habits[0].log[TODAY], undefined);
  assert.match(await run(store, { action: 'habit_stats', name: 'walk' }), /Walk/);
});

test('money: edit, delete, budgets, summary', async () => {
  const store = makeStore();
  store.getState().addTransaction({ type: 'expense', amount: 250, category: 'Food', note: 'lunch' });
  store.getState().addTransaction({ type: 'expense', amount: 900, category: 'Transport', note: 'cab' });
  await run(store, { action: 'update_transaction', match: 'lunch', newAmount: 300 });
  assert.equal(store.getState().transactions.find((t) => t.note === 'lunch').amount, 300);
  assert.match(await run(store, { action: 'set_budget', category: 'Food', amount: 200 }), /150%/);
  assert.equal(store.getState().budgets.Food, 200);
  assert.match(await run(store, { action: 'finance_summary' }), /Food ₹300 of ₹200 ⚠ over/);
  await run(store, { action: 'delete_transaction', amount: 900 });
  assert.equal(store.getState().transactions.length, 1);
  await run(store, { action: 'set_budget', category: 'Food', amount: 0 });
  assert.equal(store.getState().budgets.Food, undefined);
});

test("learning, journal, today's plan and settings", async () => {
  const store = makeStore();
  store.getState().addLearning('Rust');
  await run(store, { action: 'update_learning', title: 'rust', progress: 100, targetDate: TODAY, link: 'doc.rust-lang.org' });
  const l = store.getState().learning[0];
  assert.equal(l.progress, 100); assert.equal(l.stage, 2, '100% moves it to Applied'); assert.equal(l.links.length, 1);
  store.getState().addJournalEntry({ text: 'Good day', mood: 4 });
  await run(store, { action: 'delete_journal', match: 'good' });
  assert.equal(store.getState().journal.length, 0);
  store.getState().addPlanItems(['Gym', 'Read']);
  await run(store, { action: 'complete_plan_item', text: 'gym' }, { action: 'remove_plan_item', text: 'read' });
  assert.deepEqual(store.getState().plans[TODAY].map((i) => [i.text, i.done]), [['Gym', true]]);
  await run(store, { action: 'update_setting', quietStart: 23 });
  assert.equal(store.getState().settings.quietStart, 23);
  await run(store, { action: 'delete_learning', title: 'rust' });
  assert.equal(store.getState().learning.length, 0);
});
