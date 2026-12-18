// Which model answers (endpoint, key, fallbacks), and why one did not.
import { detectAI, pickModel, rankModels, rememberFallbacks, DEFAULT_ENDPOINT } from './llm';
import { providerFor, PROVIDERS } from './providers';

// One line on why the model did not answer, with the fix. The free tiers have a
// quota per IP: say how long the wait is and where the free token lives.
const fmtWait = (secs) => (secs >= 3600 ? `${Math.ceil(secs / 3600)} h` : secs >= 90 ? `${Math.ceil(secs / 60)} min` : `${Math.max(1, Math.round(secs))} s`);
export function aiFailureReason(e, state) {
  const msg = String(e?.message ?? '').replace(/^AI endpoint returned /, '');
  const provider = providerFor(state?.settings?.aiEndpoint || DEFAULT_ENDPOINT);
  if (e?.status === 429 || /rate limit/i.test(msg)) {
    const wait = e?.retryAfter ? ` — try again in about ${fmtWait(e.retryAfter)}` : ' — try again in a moment';
    const fix = provider && !provider.needsKey && !state?.settings?.aiKey ? `, or paste a free token from ${provider.keyUrl.replace(/^https?:\/\//, '')} in Settings → AI brain for a much higher limit` : '';
    return `the free AI tier is busy (rate limit)${wait}${fix}`;
  }
  if (e?.status === 401 || e?.status === 403) return `the AI endpoint rejected the key (${msg}) — check Settings → AI brain`;
  return `my AI model is unreachable${msg ? ` (${msg})` : ''} — check your connection or Settings → AI brain`;
}

// Resolve which endpoint/model to use.
// Configured provider first; with nothing configured, the build-time default
// endpoint (the free keyless LLM7 cloud unless VITE_AI_ENDPOINT says otherwise),
// so chat works out of the box.
export async function resolveAI(state) {
  const { aiEndpoint, aiModel, aiKey } = state.settings;

  if (aiEndpoint) {
    const provider = providerFor(aiEndpoint);
    const probe = await detectAI(aiEndpoint, { apiKey: aiKey });
    if (!probe.ok) {
      // Some OpenAI-compatible endpoints gate or omit /models. With a key and a
      // known model we can still chat — let the actual completion call decide.
      const model = aiModel || provider?.defaultModel;
      if (aiKey && model) return { ok: true, endpoint: aiEndpoint, apiKey: aiKey, model };
      return { ok: false, configured: true };
    }
    const models = provider?.mapModels ? provider.mapModels(probe.models) : probe.models;
    const usable = models.length ? models : probe.models;
    const model = pickModel(aiModel || provider?.defaultModel, usable);
    rememberFallbacks(aiEndpoint, rankModels(usable).filter((m) => m !== model).slice(0, 4));
    return { ok: true, endpoint: aiEndpoint, apiKey: aiKey, model };
  }

  // Auto mode: the build-time default endpoint, then LLM7 (free cloud, no key needed).
  const llm7 = PROVIDERS.find((p) => p.id === 'llm7');
  for (const endpoint of new Set([DEFAULT_ENDPOINT, llm7.endpoint])) {
    const probe = await detectAI(endpoint);
    if (!probe.ok) continue;
    const provider = providerFor(endpoint);
    const models = provider?.mapModels ? provider.mapModels(probe.models) : probe.models;
    const usable = models.length ? models : (provider?.fallbackModels ?? probe.models);
    const model = pickModel(aiModel || provider?.defaultModel, usable);
    rememberFallbacks(endpoint, rankModels(usable).filter((m) => m !== model).slice(0, 4));
    return { ok: true, endpoint, apiKey: '', model };
  }
  return { ok: false, configured: false };
}
