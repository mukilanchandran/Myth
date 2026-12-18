// The password vault: encryption, locking, what reaches the cloud, and chat.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { unlockVault, lockVault, isUnlocked, encryptSecret, decryptSecret, encryptPlainPasswords, driveForCloud, keepLocalSecrets, hasPassphrase, sharesPassword } from '../src/services/vault.js';
import { cloudCopy } from '../src/services/cloud/netlify.js';

beforeEach(() => lockVault());
const pw = (id, over) => ({ id, kind: 'password', title: id, username: 'me', ...over });

test('encrypts, locks, and opens again only with the right passphrase', async () => {
  await unlockVault('correct horse battery', []);
  const enc = await encryptSecret('s3cret-ü');
  assert.ok(!JSON.stringify(enc).includes('s3cret'));
  const drive = [pw('a', { enc })];
  assert.equal(hasPassphrase(drive), true);
  lockVault();
  assert.equal(isUnlocked(drive), false);
  await assert.rejects(decryptSecret(enc), /locked/);
  await assert.rejects(unlockVault('wrong passphrase', drive), /does not match/);
  assert.equal(isUnlocked(drive), false);
  await unlockVault('correct horse battery', drive);
  assert.equal(await decryptSecret(enc), 's3cret-ü');
});

test('a short first passphrase is refused', async () => {
  await assert.rejects(unlockVault('short', []), /at least/);
});

test('old plain-text passwords are encrypted in place', async () => {
  let drive = [pw('old', { secret: 'hunter2' }), { id: 'l', kind: 'link', url: 'x' }];
  await unlockVault('correct horse battery', drive);
  const n = await encryptPlainPasswords(drive, (id, patch) => { drive = drive.map((d) => (d.id === id ? { ...d, ...patch } : d)); });
  assert.equal(n, 1);
  assert.ok(!JSON.stringify(drive).includes('hunter2'));
  assert.equal(await decryptSecret(drive[0].enc), 'hunter2');
});

test('plain-text passwords never reach the cloud and are not lost on the way back', () => {
  const local = [pw('old', { secret: 'hunter2' }), pw('new', { enc: { salt: 's' } })];
  const copy = cloudCopy(JSON.stringify({ state: { drive: local }, version: 10 }));
  assert.ok(!JSON.stringify(copy).includes('hunter2'));
  assert.deepEqual(copy.state.drive[1], local[1]);
  assert.equal(keepLocalSecrets(driveForCloud(local), local)[0].secret, 'hunter2');
  // another device encrypted it meanwhile: the encrypted version wins
  assert.equal(keepLocalSecrets([pw('old', { enc: { salt: 's' } })], local)[0].secret, undefined);
});

test('chat messages that hand over a password are recognised', () => {
  for (const t of ['save my gmail password hunter2', 'store netflix password: abc123', 'my wifi password is hunter2', 'remember the office door passcode 4411']) assert.equal(sharesPassword(t), true, t);
  for (const t of ['how do I save a password?', 'add task change bank password', 'remind me to reset my password tomorrow', 'remember to change the password', 'my password is expiring tomorrow', 'add milk to the list']) assert.equal(sharesPassword(t), false, t);
});
