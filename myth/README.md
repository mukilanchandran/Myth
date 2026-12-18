# Myth — your personal assistant

Tell Myth what is going on, by text, voice or file, and it files it, reminds you, plans your
day and answers questions about your own data. One home screen; the modules open when needed.

| Read | For |
|---|---|
| [docs/features.md](docs/features.md) | what every feature does |
| [docs/deploying.md](docs/deploying.md) | Netlify, Vercel, Docker, GitHub Pages |
| [docs/cloud-sync.md](docs/cloud-sync.md) | sync between devices, encrypted passwords |
| [docs/push-setup.md](docs/push-setup.md) | notifications while the app is closed |
| [bridge/README.md](bridge/README.md) | the API / MCP server (the app does not connect to it yet) |

## Quick start

```bash
npm install
npm run dev          # http://localhost:5180
```

Lock-screen password: `mukilx` (change it — see [Configuration](#configuration)).

**AI answers work out of the box** — with nothing configured, Myth auto-connects to the
free keyless [LLM7](https://llm7.io) cloud. No account, no API key, no cost.

Want a specific provider instead? In *Settings → AI brain* pick one and paste a free
API key (2-minute signup, no credit card):

| Provider | Free key | Models |
|---|---|---|
| **LLM7** (default, no key needed) | optional: [token.llm7.io](https://token.llm7.io) | GPT-OSS 20B, Gemma 4 31B, Mistral… |
| **Groq** (recommended, fastest) | [console.groq.com/keys](https://console.groq.com/keys) | Llama 3.3 70B, GPT-OSS 120B… |
| **OpenRouter** | [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys) | NVIDIA Nemotron, GPT-OSS, Gemma (":free" models) |
| **Google Gemini** | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | Gemini 2.5 Flash |


## Project structure

```
myth/
├── src/
│   ├── main.jsx          # entry point
│   ├── app/              # the frame: shell, navigation, login, theme, global styles
│   ├── features/         # one folder per feature: its screens and its CSS
│   │                     #   home, assistant, planner, tasks, projects, calendar, reminders,
│   │                     #   track, habits, finance, learning, journal, drive, reports,
│   │                     #   today, notifications, sync, settings
│   ├── ai/               # the thinking. No React in here
│   │   ├── assistant/    # chat: prompt, model connection, offline answers, actions
│   │   ├── capture/      # a sentence → task, expense, meeting, habit…
│   │   ├── day/          # daily brief, what matters now, "what should I do now?"
│   │   ├── planner/      # trips, exams, events, project plans
│   │   ├── reminders/    # reminders and smart notifications
│   │   └── insights/     # monthly numbers and the work log
│   ├── store/            # saved data: useStore.js, built from slices/; migrations.js
│   ├── services/         # browser and network: cloud sync, password vault, notifications, weather
│   ├── shared/           # small pieces several features use
│   └── config/env.js     # every VITE_* setting
├── netlify/              # server side: cloud storage and push digests
├── bridge/               # optional local API / MCP server
├── tests/                # unit tests
├── scripts/smoke.mjs     # browser test of the built app
├── public/               # icons, service worker; media/ has backgrounds and video
├── design/               # source artwork, not shipped
├── deploy/               # Dockerfile and nginx config
└── docs/
```

**Where does new code go?** A screen goes in `features/<name>/`, logic that can be tested
without a browser in `ai/`, saved data in a slice under `store/slices/`. A new collection must
also be added to `store/emptyData.js` and to `DATA_KEYS` in `services/cloud/autoSync.js`, and
needs a step in `store/migrations.js`.

## Configuration

Copy `.env.example` to `.env.local` for local dev, or set the same keys in your host's
build-environment settings. Vite **inlines these at build time**, so they are baked into
the JavaScript bundle — treat every one of them as public.

| Variable | Default | What it does |
|---|---|---|
| `VITE_APP_NAME` | `Myth` | Name in the lock screen and notifications |
| `VITE_APP_PASSWORD` | `mukilx` | Lock-screen password |
| `VITE_AI_ENDPOINT` | `https://api.llm7.io/v1` | Any OpenAI-compatible endpoint (free LLM7 by default) |
| `VITE_AI_MODEL` | *(empty)* | Preferred model; empty auto-picks the best available |
| `VITE_BASE` | `/` | Subpath, for GitHub Pages project sites only |

> **The password is a convenience lock, not security.** It ships in plain text inside the
> bundle and anyone can read it with devtools. Never put data on a public URL that you
> would mind a stranger seeing. Data stays in the visitor's own browser unless they connect a
> sync key, so a public deployment exposes the *app*, not your content.


## Scripts

| Command | Does |
|---|---|
| `npm run dev` | dev server with hot reload, on port 5180 |
| `npm run build` | production build → `dist/` |
| `npm run preview` | serves the build locally |
| `npm test` | unit tests |
| `npm run smoke` | opens the built app in a browser and checks every module |
| `npm run lint` | oxlint over `src/` |

## Your data

Data lives in the browser: structured data in `localStorage`, files in IndexedDB. With a sync
key it is also copied to your own Netlify site. Questions to Myth AI are sent, with a snapshot
of your data, to the AI provider chosen in Settings. Settings → Export writes a full backup.
