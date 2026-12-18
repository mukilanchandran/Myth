// The password vault. Passwords kept in Drive are encrypted with a key derived
// from a passphrase only the user knows (PBKDF2-SHA-256 → AES-256-GCM), so the
// browser's storage, the backup file and the cloud copy hold ciphertext only.
//
//   • The passphrase is never stored. Forgetting it means the passwords are gone.
//   • The derived key stays in memory: reloading, locking Myth or ten idle
//     minutes locks the vault again.
//   • Every encrypted password carries its own salt and settings, so the vault
//     works on any device that has synced the items. Nothing else to sync.
//   • Passwords saved before encryption existed stay readable on this device
//     until the vault is unlocked (which encrypts them) and are never uploaded.
const ITERATIONS = 600_000;
const IDLE_MS = 10 * 60 * 1000;
export const MIN_PASSPHRASE = 8;

let session = null; // { key, salt, iterations } while unlocked
let idleTimer = null;
const listeners = new Set();
const changed = () => listeners.forEach((f) => f());
export const subscribeVault = (f) => { listeners.add(f); return () => listeners.delete(f); };

const toB64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Browsers offer encryption only on https:// and localhost. */
export const vaultAvailable = () => !!globalThis.crypto?.subtle;
export const isEncrypted = (item) => !!item?.enc;
/** A password from before encryption existed, still in plain text on this device. */
export const isPlain = (item) => item?.kind === 'password' && !item.enc && typeof item.secret === 'string';
const firstEncrypted = (drive = []) => (drive ?? []).find(isEncrypted) ?? null;
export const hasPassphrase = (drive) => !!firstEncrypted(drive);

export function isUnlocked(drive) {
  if (!session) return false;
  const first = firstEncrypted(drive);
  return !first || first.enc.salt === session.salt; // a sync may have brought another vault
}

function touch() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(lockVault, IDLE_MS);
  idleTimer.unref?.(); // never keeps a Node process (tests) alive
}

export function lockVault() {
  clearTimeout(idleTimer);
  if (!session) return;
  session = null;
  changed();
}

async function deriveKey(passphrase, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(salt), iterations },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

const open = async (key, enc) => new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(enc.iv) }, key, fromB64(enc.data)));

/** Unlock with the passphrase, or set it when nothing is encrypted yet. Throws when it is wrong. */
export async function unlockVault(passphrase, drive) {
  if (!vaultAvailable()) throw new Error('Encryption needs a secure address: open Myth over https or on localhost.');
  const first = firstEncrypted(drive);
  if (!first && passphrase.length < MIN_PASSPHRASE) throw new Error(`Use at least ${MIN_PASSPHRASE} characters.`);
  const salt = first?.enc.salt ?? toB64(crypto.getRandomValues(new Uint8Array(16)));
  const iterations = first?.enc.iterations ?? ITERATIONS;
  const key = await deriveKey(passphrase, salt, iterations);
  if (first) {
    try { await open(key, first.enc); } catch { throw new Error('That passphrase does not match.'); }
  }
  session = { key, salt, iterations };
  touch();
  changed();
}

/** Plain text → the `enc` object stored on a Drive item. */
export async function encryptSecret(secret) {
  if (!session) throw new Error('The vault is locked.');
  const { key, salt, iterations } = session;
  touch();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(secret));
  return { v: 1, salt, iterations, iv: toB64(iv), data: toB64(data) };
}

export async function decryptSecret(enc) {
  if (!session) throw new Error('The vault is locked.');
  touch();
  try { return await open(session.key, enc); } catch { throw new Error('This password was saved with a different passphrase.'); }
}

/** Encrypt every password still in plain text. `update(id, patch)` writes to the store. */
export async function encryptPlainPasswords(drive, update) {
  const plain = drive.filter(isPlain);
  for (const item of plain) update(item.id, { enc: await encryptSecret(item.secret), secret: undefined });
  return plain.length;
}

// ---- cloud sync ----

/** The Drive list as the cloud may see it: plain-text passwords stay behind. */
export const driveForCloud = (drive = []) => drive.map((item) => {
  if (item?.kind !== 'password' || !('secret' in item)) return item;
  const rest = { ...item };
  delete rest.secret;
  return rest;
});

/** The cloud's Drive list, with the plain-text passwords only this device has put back. */
export function keepLocalSecrets(incoming = [], local = []) {
  const mine = new Map((local ?? []).filter(isPlain).map((i) => [i.id, i.secret]));
  return (incoming ?? []).map((i) => (i?.kind === 'password' && !i.enc && i.secret === undefined && mine.has(i.id) ? { ...i, secret: mine.get(i.id) } : i));
}

// ---- chat ----

/** Is this chat message handing over a password? Those must not reach the AI or the saved chat. */
export function sharesPassword(text = '') {
  const t = text.trim();
  if (/\?$/.test(t) || /\b(?:remind|reminder|task|todo|habit|meeting|event)\b/i.test(t)) return false;
  return /^(?:please\s+)?(?:save|store|remember|keep|add)\s+(?!to\b)(?:(?!to\b)[\w.'@-]+\s+){0,5}(?:password|passcode)\b/i.test(t)
    || /\b(?:password|passcode)\s*(?:is|:|=)\s*\S+$/i.test(t);
}
