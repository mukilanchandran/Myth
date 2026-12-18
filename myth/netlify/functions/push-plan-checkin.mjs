// 6 PM plan check-in — 12:30 UTC = 6:00 PM IST. On days a plan was set with
// "Set today's plan", one push: what got done, and what is still open.
import { openStore } from '../lib/store.mjs';
import { runDigest } from '../lib/digest.mjs';

export default async () => {
  const result = await runDigest(openStore(), { label: 'plan', kinds: ['planCheck'], greet: false });
  console.log('push-plan-checkin', JSON.stringify(result));
};

export const config = { schedule: '30 12 * * *' };
