// LLM transport — talks to any OpenAI-compatible chat API: the free cloud
// providers in providers.js, or a custom /v1 endpoint set in Settings → AI brain.

import { AI_ENDPOINT } from '../../config/env';

export const DEFAULT_ENDPOINT = AI_ENDPOINT;

// Session cache so we don't probe on every keystroke.
let detected = null; // { ok: boolean, models: string[], endpoint, key, at: number }

/** Probe an endpoint and list its available models. Providers that need an API key need it here too. */
export async function detectAI(endpoint = DEFAULT_ENDPOINT, { force = false, apiKey = '' } = {}) {
  const key = apiKey || '';
  if (!force && detected && Date.now() - detected.at < 60_000 && detected.endpoint === endpoint && detected.key === key) {
    return detected;
  }
  try {
    const base = endpoint.replace(/\/$/, '');
    const res = await fetch(`${base}/models`, {
      headers: key ? { Authorization: `Bearer ${key}` } : {},
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    const models = (data.data ?? []).map((m) => m.id);
    detected = { ok: true, models, endpoint, key, at: Date.now() };
  } catch {
    detected = { ok: false, models: [], endpoint, key, at: Date.now() };
  }
  return detected;
}

// Quality ranking for auto-selection — best general open models first.
const MODEL_RANK = [
  /gpt-5(?!-nano)/i,
  /gpt-4\.1(?!-nano|-mini)/i,
  /gpt-4o(?!-mini)/i,
  /nemotron-3-ultra/i,
  /llama[-.]?3\.3[-.]?70b/i,
  /gpt-oss-120b/i,
  /nemotron-3-super/i,
  /gemma-4-31b|gemma4[:\-]31b/i,
  /gpt-oss[:\-]?20b/i,
  /nemotron-3-nano/i,
  /glm-5/i,
  /minimax/i,
  /deepseek-chat/i,
  /qwen3(?:[:\-](?!0\.6b|1\.7b))/i,
  /gemini-2\.5-flash(?!-lite)/i,
  /llama3\.1|llama-3\.1/i,
  /qwen2\.5(?::(?!0\.5b|1\.5b))/i,
  /gemma3(?::(?!1b))|gemma-3-27b/i,
  /mistral(?!-embed)/i,
  /llama3\.2|llama-3\.2/i,
  /gemini-2\.5-flash-lite/i,
  /phi/i,
];

/** Rank available models by quality; chat models only. */
export function rankModels(models) {
  const chatty = models.filter((m) => !/embed|bge|nomic|minilm|code/i.test(m));
  return [...chatty].sort((a, b) => {
    const ra = MODEL_RANK.findIndex((rx) => rx.test(a));
    const rb = MODEL_RANK.findIndex((rx) => rx.test(b));
    return (ra === -1 ? 99 : ra) - (rb === -1 ? 99 : rb);
  });
}

/**
 * Pick the model to use. An explicit preference wins when available;
 * otherwise the top-ranked available model is chosen automatically.
 */
export function pickModel(preferred, models) {
  if (!models.length) return preferred || '';
  if (preferred && models.some((m) => m === preferred || m.startsWith(preferred + ':'))) {
    return models.find((m) => m === preferred) ?? models.find((m) => m.startsWith(preferred + ':'));
  }
  const ranked = rankModels(models);
  return ranked[0] ?? models[0];
}

// Other usable models per endpoint, best first — filled in by resolveAI() so a
// model the host has just retired (or put behind a key) does not take the chat
// down with it: streamChat() moves on to the next one.
const fallbacks = new Map();
export const rememberFallbacks = (endpoint, models) => fallbacks.set((endpoint || DEFAULT_ENDPOINT).replace(/\/$/, ''), models.filter(Boolean));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// what the server said, for the error the user sees ("Rate limit exceeded", "Model … unavailable")
async function errorReason(res) {
  try { const j = await res.json(); return { message: j.error?.message ?? j.message ?? '', code: j.error?.code ?? '', retryAfter: Number(j.error?.retry_after ?? res.headers.get('retry-after') ?? 0) }; }
  catch { return { message: '', code: '', retryAfter: Number(res.headers.get('retry-after') ?? 0) }; }
}

/**
 * Streaming chat completion. Calls onToken(fullTextSoFar) as tokens arrive.
 * Returns the final text. Throws on network/HTTP errors — with the server's
 * reason in the message. A short rate limit (a few seconds) is waited out once;
 * a long one is reported at once with `retryAfter` (seconds) — the free tiers
 * count every call, so retrying only lengthens the lockout. A model that is
 * unavailable (retired, behind a key, 5xx) is swapped for the next one
 * resolveAI() found.
 */
export async function streamChat({ endpoint, model, apiKey, messages, onToken, temperature = 0.5 }) {
  const base = (endpoint || DEFAULT_ENDPOINT).replace(/\/$/, '');
  const candidates = [model, ...(fallbacks.get(base) ?? []).filter((m) => m !== model)];
  let res = null;
  let lastError = null;
  for (let i = 0; i < candidates.length; i += 1) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
        body: JSON.stringify({ model: candidates[i], messages, temperature, stream: true }),
      });
      if (res.ok && res.body) break;
      const why = await errorReason(res);
      lastError = new Error(`AI endpoint returned ${res.status}${why.message ? `: ${why.message}` : ''}`);
      lastError.status = res.status;
      lastError.retryAfter = why.retryAfter || 0;
      if (res.status === 429 && attempt === 0 && why.retryAfter <= 5) { await sleep(Math.max(800, why.retryAfter * 1000)); continue; }
      res = null;
      break;
    }
    if (res) break;
    // the model itself is the problem → try the next one; anything else (bad key, no network) is final
    const swappable = lastError && (lastError.status === 400 || lastError.status === 404 || lastError.status >= 500 || (lastError.status === 401 && !apiKey && i + 1 < candidates.length));
    if (!swappable) break;
  }
  if (!res) throw lastError ?? new Error('AI endpoint unreachable');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop(); // keep incomplete line for next chunk
    for (const line of lines) {
      const payload = line.replace(/^data:\s*/, '').trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const delta = JSON.parse(payload).choices?.[0]?.delta?.content;
        if (delta) {
          text += delta;
          onToken?.(text);
        }
      } catch { /* partial JSON — ignored, handled by buffering */ }
    }
  }
  return text;
}
