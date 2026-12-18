# Deploying

### Docker Compose (recommended for a home server / LAN)

```bash
docker compose up -d --build
```

App on <http://localhost:8080>. AI answers come from the free cloud provider chosen in
Settings → AI brain (LLM7 by default, no key needed).

Override config without editing files:

```bash
APP_PASSWORD=my-secret AI_ENDPOINT=https://api.groq.com/openai/v1 docker compose up -d --build
```

### Docker — app only

```bash
docker build -f deploy/Dockerfile -t myth \
  --build-arg VITE_APP_PASSWORD=my-secret .
docker run -d -p 8080:80 --name myth myth
```

### Netlify / Vercel

Push to Git and import the repo. `netlify.toml` / `vercel.json` already set the build
command, publish directory, SPA rewrites and cache headers. Add your `VITE_*` values in
the host's environment-variables UI, then redeploy so they get baked in.

Netlify is the recommended host: it also runs the cloud-storage functions and the
scheduled push digests — see [Cloud storage & sync](cloud-sync.md).
On Vercel or any other host the app still works, but with the browser as its only storage.

### GitHub Pages

Enable Pages → Source: **GitHub Actions**. The included workflow builds on every push to
`main`, sets `VITE_BASE` to your repo name automatically, copies `index.html` to
`404.html` for SPA routing, and publishes. Put the password in a repo secret named
`APP_PASSWORD`.

### Static host / any web server

```bash
npm run build      # → dist/
npm run preview    # verify the production build locally on :4173
```

Upload `dist/`. The only server requirement is a **SPA fallback**: serve `index.html` for
unknown paths.


## The AI in production — read this before deploying publicly

The browser calls the AI endpoint **directly**. The web server never touches it.

**Use a free cloud provider** (LLM7 by default, or Groq / OpenRouter / Gemini — see
[Quick start](../README.md#quick-start)): they work from any device, over HTTPS, with a free key each
user pastes once in Settings → AI brain. If you point `VITE_AI_ENDPOINT` at a custom
OpenAI-compatible server instead, it must allow your app's origin (CORS) and be served
over HTTPS when the app is, or the browser will block the calls.

If the AI is unreachable, nothing breaks: the assistant falls back to its offline brain,
which answers questions about tasks, priorities, reports, habits and spending without any
model at all.
