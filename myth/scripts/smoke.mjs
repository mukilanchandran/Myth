// End-to-end smoke test in a real browser, against the built app and fake data.
// Opens every module, saves an encrypted password and erases everything.
//   npm run build && npm run smoke        (SHOT_DIR=folder also saves screenshots)
// Calls to the internet are blocked: nothing leaves the machine.
import { chromium } from 'playwright';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import path from 'node:path';

const PORT = 4179;
const BASE = `http://localhost:${PORT}/`;
const PASSWORD = process.env.VITE_APP_PASSWORD || 'mukilx';
const server = await preview({ preview: { port: PORT, strictPort: true, host: 'localhost' } });
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const errors = [];
let step = 'start';
let failed = false;

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.route((url) => url.hostname !== 'localhost', (r) => r.abort());
  page.on('pageerror', (e) => errors.push(`${step}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(`${step}: ${m.text().slice(0, 300)}`); });
  const shot = async (name) => { if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, `${name}.png`) }); };
  const saved = () => page.evaluate(() => localStorage.getItem('myth-db'));
  const login = async () => {
    await page.goto(BASE);
    await page.locator('input[type=password]').fill(PASSWORD);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__myth.useStore.getState().authed);
  };
  const panel = async (key) => { step = key; await page.evaluate((k) => window.__myth.useUI.getState().setPanel(k), key); await page.waitForTimeout(500); };

  step = 'home';
  await login();
  await page.evaluate(() => {
    const s = window.__myth.useStore.getState();
    s.addProject({ name: 'Demo project' });
    s.addTask({ title: 'Demo task', due: new Date().toISOString().slice(0, 10) });
    s.addReminder({ title: 'Demo reminder' });
    s.addHabit({ name: 'Read' });
    s.addWorkLog({ title: 'Fixed the demo' });
    s.addDriveItem({ kind: 'password', title: 'Old account', username: 'me', secret: 'old-plain-secret' });
  });
  await page.waitForTimeout(1200);
  await shot('home');

  for (const key of ['today', 'tasks', 'projects', 'calendar', 'reminders', 'track', 'habits', 'finance', 'learning', 'reports', 'planner', 'assistant', 'settings']) { await panel(key); await shot(key); }

  await panel('drive');
  await page.getByRole('button', { name: 'Encrypt now' }).click();
  await page.getByLabel('Vault passphrase').fill('a demo passphrase');
  await page.getByLabel('Repeat passphrase').fill('a demo passphrase');
  await shot('vault-setup');
  await page.getByRole('button', { name: 'Set passphrase' }).click();
  await page.getByText('not encrypted yet').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Password', exact: true }).click();
  await page.getByLabel('What is it for?').fill('New account');
  await page.getByRole('dialog').locator('input[type=password]').fill('brand-new-secret');
  await page.getByRole('button', { name: 'Save password' }).click();
  await page.getByText('New account').waitFor();
  assert.doesNotMatch(await saved(), /old-plain-secret|brand-new-secret/, 'a password was stored in plain text');
  await page.getByRole('button', { name: 'Show password' }).first().click();
  await page.getByText('brand-new-secret').waitFor();
  await shot('drive');

  step = 'unlock after reload';
  await login();
  await panel('drive');
  await page.getByRole('button', { name: 'Unlock' }).first().click();
  await page.getByLabel('Vault passphrase').fill('not the passphrase');
  await page.getByRole('dialog').getByRole('button', { name: 'Unlock' }).click();
  await page.getByText('does not match').waitFor();
  await page.getByLabel('Vault passphrase').fill('a demo passphrase');
  await page.getByRole('dialog').getByRole('button', { name: 'Unlock' }).click();
  await page.getByRole('button', { name: 'Show password' }).last().click();
  await page.getByText('old-plain-secret').waitFor();

  step = 'password in chat';
  await page.evaluate(() => window.__myth.useUI.getState().setPanel('assistant'));
  const box = page.locator('.canvas-main').getByRole('textbox').last();
  await box.fill('save my wifi password chat-secret-1');
  await box.press('Enter');
  await page.waitForFunction(() => window.__myth.useUI.getState().panel === 'drive');
  await page.waitForTimeout(300);
  assert.doesNotMatch(await saved(), /chat-secret-1/, 'a password stayed in the chat');

  await panel('settings');
  step = 'erase';
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Reset everything' }).click();
  await page.getByText('Erased').waitFor();
  const left = await page.evaluate(() => { const s = window.__myth.useStore.getState(); return ['tasks', 'projects', 'reminders', 'habits', 'worklog', 'drive', 'chat'].filter((k) => s[k].length); });
  assert.deepEqual(left, [], 'collections left after an erase');
} catch (e) {
  failed = true;
  console.error(`✖ ${step}: ${e.message}`);
} finally {
  await browser.close();
  await server.close();
}
errors.forEach((e) => console.error(`✖ ${e}`));
if (!failed && !errors.length) console.log('✔ smoke test passed');
process.exit(failed || errors.length ? 1 : 0);
