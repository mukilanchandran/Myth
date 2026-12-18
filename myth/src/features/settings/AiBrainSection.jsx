// Which AI provider and model Myth talks to.
import { useEffect, useState } from 'react';
import { Stack, Group, Text, TextInput, Box, Button, PasswordInput, Badge, Select, Anchor } from '@mantine/core';
import { IconRefresh, IconSparkles, IconExternalLink } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { aiFailureReason } from '../../ai/assistant/connection';
import { detectAI, streamChat, pickModel, DEFAULT_ENDPOINT } from '../../ai/assistant/llm';
import { PROVIDERS, providerFor } from '../../ai/assistant/providers';

export default function AiBrainSection({ settings, setSettings }) {
  const [ai, setAi] = useState({ checking: true, ok: false, models: [] });
  const [testing, setTesting] = useState(false);

  const isAuto = !settings.aiEndpoint;
  const endpoint = settings.aiEndpoint || DEFAULT_ENDPOINT;
  const llm7 = PROVIDERS.find((p) => p.id === 'llm7');
  // In auto mode the badge/model list reflect whichever endpoint actually answered
  // (the default endpoint first, then keyless LLM7) — same chain resolveAI uses.
  const activeEndpoint = ai.endpoint || endpoint;
  const provider = providerFor(activeEndpoint);
  const providerId = isAuto ? 'auto' : (providerFor(endpoint)?.id ?? 'custom');
  // Model list shown to the user: the provider's chat models, or its curated
  // fallbacks when /models can't be listed yet (e.g. key not entered).
  const shownModels = (() => {
    const mapped = provider?.mapModels ? provider.mapModels(ai.models) : ai.models;
    if (mapped.length) return mapped;
    return provider?.fallbackModels ?? [];
  })();

  const refresh = async (force = true) => {
    setAi((s) => ({ ...s, checking: true }));
    let ep = endpoint;
    let probe = await detectAI(ep, { force, apiKey: settings.aiKey });
    if (!probe.ok && isAuto) {
      ep = llm7.endpoint;
      probe = await detectAI(ep, { force });
    }
    setAi({ checking: false, ok: probe.ok, models: probe.models, endpoint: ep });
    return probe;
  };

  useEffect(() => { refresh(false); }, [settings.aiEndpoint, settings.aiKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickProvider = (id) => {
    if (id === 'auto') { setSettings({ aiEndpoint: '', aiModel: '' }); return; }
    const p = PROVIDERS.find((x) => x.id === id);
    if (!p) return; // "custom" — user edits the endpoint field directly
    setSettings({ aiEndpoint: p.endpoint, aiModel: p.defaultModel || '' });
  };

  const testModel = async () => {
    setTesting(true);
    try {
      const model = pickModel(settings.aiModel || provider?.defaultModel, shownModels.length ? shownModels : ai.models);
      const reply = await streamChat({
        endpoint: activeEndpoint, model, apiKey: settings.aiKey,
        messages: [{ role: 'user', content: 'Reply with one short friendly sentence confirming you are connected to Myth.' }],
      });
      notifications.show({ color: 'green', title: `${model} is live ✓`, message: reply.slice(0, 140) });
    } catch (e) {
      notifications.show({ color: 'red', title: 'Test failed', message: aiFailureReason(e, { settings }) });
    } finally {
      setTesting(false);
    }
  };

  return (
    <Box className="glass" p="md" style={{ borderRadius: 16 }}>
      <Group justify="space-between" mb={4}>
        <Text fw={700} fz={14}>AI brain — free providers</Text>
        <Badge
          variant="light" size="sm"
          color={ai.checking ? 'gray' : ai.ok ? 'green' : 'red'}
        >
          {ai.checking ? 'checking…' : ai.ok ? `connected · ${(shownModels.length || ai.models.length)} model${(shownModels.length || ai.models.length) === 1 ? '' : 's'}` : 'not connected'}
        </Badge>
      </Group>
      <Text fz={12.5} c="dimmed" mb="sm">
        Works out of the box: Myth auto-connects to the free LLM7 cloud (no key, no signup).
        Prefer Groq/OpenRouter/Gemini? Pick one and paste a free key.
      </Text>
      <Stack gap="sm">
        <Select
          radius="md" label="Provider" allowDeselect={false}
          value={providerId}
          data={[
            { value: 'auto', label: 'Auto — free, no setup (LLM7 cloud)' },
            ...PROVIDERS.map((p) => ({ value: p.id, label: p.label })),
            { value: 'custom', label: 'Custom endpoint (any OpenAI-compatible)' },
          ]}
          onChange={(v) => v && pickProvider(v)}
        />
        {isAuto ? (
          <Text fz={12} c="dimmed" mt={-6}>
            Zero-setup mode. Note: questions go to the free LLM7 cloud service — pick a specific provider if you want to control where your data goes.
          </Text>
        ) : provider?.note ? (
          <Text fz={12} c="dimmed" mt={-6}>{provider.note}</Text>
        ) : null}
        {!isAuto && provider?.keyUrl && (
          <Anchor href={provider.keyUrl} target="_blank" rel="noreferrer" fz={12.5} fw={600} mt={-6}>
            <Group gap={4} component="span">{provider.needsKey ? 'Get your free API key here' : 'Optional free token (higher rate limits)'} <IconExternalLink size={13} /></Group>
          </Anchor>
        )}
        <TextInput
          key={providerId === 'custom' ? 'custom' : endpoint}
          radius="md" label="Endpoint" placeholder={isAuto ? 'auto-detected' : DEFAULT_ENDPOINT}
          description={providerId === 'custom' ? 'Any OpenAI-compatible /v1 endpoint (LM Studio, llama.cpp, vLLM…)' : isAuto ? 'Auto: the free LLM7 cloud' : 'Set automatically by the provider above'}
          defaultValue={settings.aiEndpoint}
          onBlur={(e) => setSettings({ aiEndpoint: e.currentTarget.value.trim() })}
        />
        <Group grow>
          {shownModels.length > 0 ? (
            <Select
              radius="md" label="Model" data={shownModels} allowDeselect={false} searchable
              value={pickModel(settings.aiModel || provider?.defaultModel, shownModels)}
              onChange={(v) => v && setSettings({ aiModel: v })}
            />
          ) : (
            <TextInput
              radius="md" label="Model" placeholder="model id"
              defaultValue={settings.aiModel}
              onBlur={(e) => setSettings({ aiModel: e.currentTarget.value.trim() })}
            />
          )}
          <PasswordInput
            radius="md" label={provider?.needsKey ? 'API key (free)' : 'API key (if required)'}
            placeholder={provider?.needsKey ? 'paste your free key' : 'not needed for this provider'}
            defaultValue={settings.aiKey}
            onBlur={(e) => setSettings({ aiKey: e.currentTarget.value.trim() })}
          />
        </Group>
        <Group gap="xs">
          <Button size="xs" radius="xl" variant="light" leftSection={<IconRefresh size={14} />} loading={ai.checking} onClick={() => refresh()}>
            Re-detect
          </Button>
          <Button size="xs" radius="xl" variant="light" color="forest" leftSection={<IconSparkles size={14} />} loading={testing} disabled={!ai.ok && !settings.aiKey} onClick={testModel}>
            Test model
          </Button>
        </Group>
      </Stack>
    </Box>
  );
}
