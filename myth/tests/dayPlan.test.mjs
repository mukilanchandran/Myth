// Today's plan is deleted once its day ends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pruneOldPlans } from '../src/store/helpers.js';

const item = (text) => [{ id: text, text, done: false, doneAt: null }];

test('past days are deleted, today and later days stay', () => {
  const plans = { '2026-12-15': item('old'), '2026-12-16': item('yesterday'), '2026-12-17': item('today'), '2026-12-18': item('tomorrow') };
  assert.deepEqual(Object.keys(pruneOldPlans(plans, '2026-12-17')), ['2026-12-17', '2026-12-18']);
});

test('nothing old: the same object comes back, so nothing re-saves or re-syncs', () => {
  const plans = { '2026-12-17': item('today') };
  assert.equal(pruneOldPlans(plans, '2026-12-17'), plans);
  assert.deepEqual(pruneOldPlans({}, '2026-12-17'), {});
  assert.deepEqual(pruneOldPlans(undefined, '2026-12-17'), {});
});

test('just after midnight yesterday\'s plan is gone', () => {
  assert.deepEqual(pruneOldPlans({ '2026-12-17': item('today') }, '2026-12-18'), {});
});
