# Cloud storage & sync

By default everything lives in the browser. To add real cloud storage — platform data
backup, project document files, and moving between devices — Myth uses the Netlify site's
own storage, [Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/),
through two small serverless functions in [`netlify/functions/`](../netlify/functions/).
It is part of Netlify's Free plan: no second account, no credit card. One-time setup:

1. Deploy the app on Netlify (Git import — see [Deploying](deploying.md#netlify--vercel)).
2. In Netlify: **Site configuration → Environment variables → Add a variable**:
   `MYTH_SYNC_KEY` = a long passphrase you invent (12+ characters; this is the only thing
   guarding your data, so make it a real passphrase). To let several people share one site,
   separate several keys with commas — each key gets its own private space.
3. **Deploys → Trigger deploy** (environment variables only reach new deploys).
4. Open the app from its Netlify address: **Settings → Cloud storage & sync** → paste the
   same passphrase → **Connect**.

From then on **sync is automatic**: every change is pushed within a few seconds, and each
device pulls the latest copy when it opens, comes back to the front, or every two minutes.
The cloud icon in the top bar shows the state (off, syncing, synced, offline, problem).
Uploaded project documents ride along automatically.

- **Adding a device:** open the app there and paste the passphrase into the banner on the
  home screen, or use **Settings → Copy device link** on a connected device and open that
  link once on the new one — it connects by itself. The link contains the key; keep it to
  yourself.
- **First connection with data on both sides** (this device and the cloud both have items)
  asks which copy to keep; the other is replaced everywhere. Asked once per device.
- **Conflicts:** last write wins per snapshot. Because every device pulls when it comes to
  the front, only two devices editing at the very same minute can lose the earlier edit.
- **Erase:** **Settings → Reset everything** empties this device and the cloud; other devices
  empty on their next open. New installs start empty — there is no demo data.
- **Push now / Pull cloud copy** in Settings remain for manual control.

How it holds up: the sync key never ships in the bundle (it is not a `VITE_*` value) — it
lives in Netlify's environment and in each device's own settings. Objects are stored under
a namespace derived from a hash of the key, so the key itself is never written anywhere.
Large documents travel in 4 MB parts because a Netlify Function carries at most 6 MB per
request. There is no fixed storage cap on the Free plan; storage and transfer draw on its
300 monthly credits (about 15 GB of bandwidth).

**Running the app somewhere else** (Vite dev server, Docker, GitHub Pages)? The cloud API
only exists on Netlify, so either run `npm run dev:cloud` (Netlify CLI: Vite + functions
+ a local Blobs sandbox on <http://localhost:8888>) or set **Site URL** in the same Settings
card to your Netlify address — the functions accept cross-origin calls.


## Passwords

Passwords saved in Drive are encrypted in the browser with a passphrase you choose
(PBKDF2 and AES-256-GCM, see `src/services/vault.js`). The browser, the backup file and the
cloud copy only hold the encrypted version. The vault locks on reload, when you lock Myth and
after ten idle minutes.

- **A forgotten passphrase cannot be recovered**, and neither can the passwords.
- Passwords saved by older versions show an **Encrypt now** banner in Drive. Until then they
  stay on the device they were saved on and are not uploaded.
- Encryption needs https or localhost; browsers do not offer it on plain http addresses.
- Everything else (tasks, notes, files, API keys in Settings) is synced without this encryption.
