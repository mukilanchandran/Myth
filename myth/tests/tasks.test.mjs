// Tasks: smart quick add, many at once, overdue → today, timer time, chat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import dayjs from 'dayjs';
import { createStore } from 'zustand/vanilla';
import { readQuickAdd, readMinutes, fmtEstimate } from '../src/ai/capture/taskQuickAdd.js';
import { runActions } from '../src/ai/assistant/actions.js';
import { workSlice } from '../src/store/slices/work.js';
import { daySlice } from '../src/store/slices/day.js';
import { trackSlice } from '../src/store/slices/track.js';
import { sortTasks, groupOf } from '../src/features/tasks/taskViews.js';

const TODAY = dayjs().format('YYYY-MM-DD');
const NOW = new Date('2026-12-17T10:00:00');
const makeStore = () => createStore((set, get) => ({ ...workSlice(set, get), ...daySlice(set, get), ...trackSlice(set, get), events: [], addEvent: () => {}, addXp: () => {}, settings: {} }));
const run = async (store, ...actions) => (await runActions(actions, { store })).join('\n');

test('quick add reads date, project, priority, tags, estimate and repeat', () => {
  const projects = [{ id: 'p1', name: 'Home Admin' }];
  const q = readQuickAdd('Pay rent friday #home !5 @bills @Money ~30m every month', projects, NOW);
  assert.equal(q.title, 'Pay rent');
  assert.equal(q.due, '2026-12-18');
  assert.equal(q.projectId, 'p1');
  assert.equal(q.priority, 5);
  assert.deepEqual(q.tags, ['bills', 'money']);
  assert.equal(q.estimate, 30);
  assert.equal(q.repeat, 'monthly');
});

test('quick add: plain text stays plain; unknown project is offered as new; word priorities', () => {
  assert.deepEqual(readQuickAdd('Write blog post', [], NOW), { title: 'Write blog post', due: null, priority: null, projectId: null, projectName: null, tags: [], estimate: null, repeat: null });
  const q = readQuickAdd('Call Ravi tomorrow #side-project !high ~1.5h', [], NOW);
  assert.equal(q.title, 'Call Ravi');
  assert.equal(q.due, '2026-12-18');
  assert.equal(q.projectName, 'side project');
  assert.equal(q.projectId, null);
  assert.equal(q.priority, 4);
  assert.equal(q.estimate, 90);
  const bug = readQuickAdd('Email the team about #5 bug', [], NOW);
  assert.equal(bug.title, 'Email the team about #5 bug');
  assert.equal(bug.projectName, null);
});

test('minutes and their labels', () => {
  assert.equal(readMinutes('45m'), 45);
  assert.equal(readMinutes('2h'), 120);
  assert.equal(readMinutes('1h30m'), 90);
  assert.equal(readMinutes('nonsense'), null);
  assert.equal(fmtEstimate(90), '1h 30m');
  assert.equal(fmtEstimate(30), '30m');
});

test('many at once, duplicate, overdue to today', () => {
  const store = makeStore();
  const s = () => store.getState();
  s().addTask({ title: 'A', due: '2026-01-01' });
  s().addTask({ title: 'B', due: '2026-01-02', subtasks: [{ id: 'x', text: 'step', done: true }] });
  s().addTask({ title: 'C' });
  assert.equal(s().rescheduleOverdue(), 2);
  assert.ok(s().tasks.filter((t) => t.title !== 'C').every((t) => t.due === TODAY));
  const ids = s().tasks.filter((t) => t.title !== 'A').map((t) => t.id);
  s().updateTasks(ids, { priority: 5 });
  assert.equal(s().tasks.filter((t) => t.priority === 5).length, 2);
  s().duplicateTask(s().tasks.find((t) => t.title === 'B').id);
  const copy = s().tasks.find((t) => t.title === 'B (copy)');
  assert.equal(copy.subtasks[0].done, false);
  s().updateTasks(ids, { status: 'done' });
  assert.equal(s().tasks.filter((t) => t.status === 'done').length, 2);
  s().deleteTasks(ids);
  assert.deepEqual(s().tasks.map((t) => t.title).sort(), ['A', 'B (copy)']);
});

test('a timer started from a task adds its minutes to the task', () => {
  const store = makeStore();
  store.getState().addTask({ title: 'Write report' });
  const id = store.getState().tasks[0].id;
  store.getState().startWorkTimer({ title: 'Write report', taskId: id });
  store.setState({ worklogTimer: { ...store.getState().worklogTimer, startedAt: dayjs().subtract(25, 'minute').toISOString() } });
  store.getState().stopWorkTimer();
  assert.equal(store.getState().tasks[0].spentMinutes, 25);
  assert.equal(store.getState().worklog.length, 1);
});

test('chat: tags, estimate, waiting on, steps, duplicate, overdue', async () => {
  const store = makeStore();
  await run(store, { action: 'add_task', title: 'Quote for client', tags: ['work', '@Sales'], estimate: '45m', steps: ['Draft', 'Send'], waitingOn: 'Ravi' });
  let t = store.getState().tasks[0];
  assert.deepEqual(t.tags, ['work', 'sales']); assert.equal(t.estimate, 45); assert.equal(t.subtasks.length, 2); assert.equal(t.waitingOn, 'Ravi');
  await run(store, { action: 'update_task', title: 'quote', addTag: 'urgent', estimate: '2h', waitingOn: '' });
  t = store.getState().tasks[0];
  assert.deepEqual(t.tags, ['work', 'sales', 'urgent']); assert.equal(t.estimate, 120); assert.equal(t.waitingOn, null);
  assert.match(await run(store, { action: 'list_tasks', tag: 'sales' }), /Quote for client · ~2h/);
  await run(store, { action: 'duplicate_task', title: 'quote' });
  assert.equal(store.getState().tasks.length, 2);
  store.getState().addTask({ title: 'Late one', due: '2026-01-01' });
  assert.match(await run(store, { action: 'reschedule_overdue' }), /1 overdue task moved/);
  assert.match(await run(store, { action: 'reschedule_overdue' }), /Nothing is overdue/);
});

test('sorting and grouping', () => {
  const now = dayjs('2026-12-17');
  const rows = [{ title: 'b', priority: 2, due: '2026-12-20', created: '1' }, { title: 'a', priority: 5, due: null, created: '2' }, { title: 'c', priority: 3, due: '2026-12-01', created: '3' }];
  assert.deepEqual(sortTasks(rows, 'smart').map((t) => t.title), ['c', 'b', 'a']);
  assert.deepEqual(sortTasks(rows, 'priority').map((t) => t.title), ['a', 'c', 'b']);
  assert.deepEqual(sortTasks(rows, 'newest').map((t) => t.title), ['c', 'a', 'b']);
  assert.deepEqual(rows.map((t) => groupOf(t, now)), ['week', 'none', 'overdue']);
});
