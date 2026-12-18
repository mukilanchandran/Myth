// The numbers on the Tasks dashboard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import dayjs from 'dayjs';
import { completionsByDay, doneStreak, onTimeRate, weekOf, weekSummary, projectProgress, waitingOn, focusTask } from '../src/ai/insights/taskStats.js';

const NOW = dayjs('2026-12-17T12:00:00'); // a Thursday
const at = (d) => `${d}T10:00:00.000Z`;

test('completions per day and the streak', () => {
  const tasks = [
    { status: 'done', completedAt: at('2026-12-17') }, { status: 'done', completedAt: at('2026-12-16') },
    { status: 'done', completedAt: at('2026-12-16') }, { status: 'done', completedAt: at('2026-12-14') },
    { status: 'todo', created: at('2026-12-17') },
  ];
  const days = completionsByDay(tasks, 7, NOW);
  assert.equal(days.at(-1).added, 1, 'tasks added that day are counted too');
  assert.equal(days.length, 7);
  assert.equal(days.at(-1).done, 1);
  assert.equal(days.at(-2).done, 2);
  assert.equal(doneStreak(tasks, NOW), 2, '16th and 17th; the 15th breaks it');
  assert.equal(doneStreak(tasks.slice(1), NOW), 1, 'nothing today yet still counts yesterday');
});

test('finishing on time', () => {
  assert.equal(onTimeRate([], NOW), null);
  const tasks = [
    { status: 'done', due: '2026-12-16', completedAt: at('2026-12-15') },
    { status: 'done', due: '2026-12-16', completedAt: at('2026-12-16') },
    { status: 'done', due: '2026-12-10', completedAt: at('2026-12-12') },
    { status: 'done', due: '2026-12-10', completedAt: at('2026-12-01') },
  ];
  assert.equal(onTimeRate(tasks, NOW), 75);
});

test('the week runs Monday to Sunday; summary counts goal, focus and due', () => {
  const week = weekOf(NOW);
  assert.equal(week[0].format('YYYY-MM-DD'), '2026-12-14');
  assert.equal(week[6].format('ddd'), 'Sun');
  const tasks = [
    { status: 'done', completedAt: at('2026-12-15') }, { status: 'done', completedAt: at('2026-12-16') },
    { status: 'done', completedAt: at('2026-12-09') },
    { status: 'todo', due: '2026-12-17' }, { status: 'todo', due: '2026-12-01' }, { status: 'doing' },
  ];
  const worklog = [{ date: '2026-12-15', minutes: 90 }, { date: '2026-12-17', minutes: 30 }, { date: '2026-12-08', minutes: 600 }];
  const w = weekSummary(tasks, worklog, 4, NOW);
  assert.equal(w.done, 2); assert.equal(w.doneLast, 1); assert.equal(w.goalPct, 50);
  assert.equal(w.focusMinutes, 120); assert.equal(w.focus.find((d) => d.today).minutes, 30);
  assert.equal(w.open, 3); assert.equal(w.dueToday, 1); assert.equal(w.overdue, 1);
});

test('project progress, waiting on, and the task to do now', () => {
  const projects = [{ id: 'a', name: 'Site', deadline: '2026-12-20' }, { id: 'b', name: 'Done one', status: 'done' }, { id: 'c', name: 'Empty' }];
  const tasks = [
    { id: 1, title: 'Copy', projectId: 'a', status: 'done', priority: 3 },
    { id: 2, title: 'Deploy', projectId: 'a', status: 'todo', priority: 3, due: '2026-12-19', created: '2026-12-01' },
    { id: 3, title: 'Logo', projectId: 'a', status: 'todo', priority: 5, waitingOn: 'Ravi', created: '2026-12-02' },
    { id: 4, title: 'Late thing', status: 'todo', priority: 2, due: '2026-12-10' },
    { id: 5, title: 'Quote', status: 'todo', priority: 4, waitingOn: 'ravi ', created: '2026-11-30' },
  ];
  const [site, ...rest] = projectProgress(projects, tasks, NOW);
  assert.equal(rest.length, 0, 'finished and empty projects are left out');
  assert.equal(site.pct, 33); assert.equal(site.daysLeft, 3); assert.equal(site.next.title, 'Deploy');
  const people = waitingOn(tasks);
  assert.equal(people.length, 1, 'same person, any spelling case');
  assert.equal(people[0].tasks.length, 2);
  assert.equal(focusTask(tasks, NOW).title, 'Late thing', 'overdue beats priority; waiting tasks are skipped');
});
