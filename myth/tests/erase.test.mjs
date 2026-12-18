// "Reset everything" must empty every collection that Myth saves and syncs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyData } from '../src/store/emptyData.js';
import { DATA_KEYS } from '../src/services/cloud/autoSync.js';

test('every synced collection is emptied by an erase (settings stay on purpose)', () => {
  const empty = emptyData();
  assert.deepEqual(DATA_KEYS.filter((k) => k !== 'settings' && !(k in empty)), []);
  assert.deepEqual(empty.reminders, []);
});
