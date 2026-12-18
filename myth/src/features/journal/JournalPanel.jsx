import { useState } from 'react';
import { Stack, Group, Text, Box, Textarea, Button, ActionIcon, ThemeIcon, Tooltip, TextInput, Badge } from '@mantine/core';
import { IconMoodHappy, IconMoodSmile, IconMoodEmpty, IconMoodSad, IconTrash, IconSparkles, IconPencil, IconSearch, IconFlame, IconHistory } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import dayjs from 'dayjs';
import { useStore } from '../../store/useStore';
import EmptyState from '../../shared/EmptyState';
import { resolveAI } from '../../ai/assistant/connection';
import { streamChat } from '../../ai/assistant/llm';

const MOODS = [
  { value: 5, label: 'great', icon: IconMoodHappy, color: '#0D2D1C' },
  { value: 4, label: 'good', icon: IconMoodSmile, color: '#74b816' },
  { value: 3, label: 'okay', icon: IconMoodEmpty, color: '#f08c00' },
  { value: 2, label: 'low', icon: IconMoodSad, color: '#e8590c' },
];

const moodOf = (v) => MOODS.find((m) => m.value === v) ?? (v >= 4 ? MOODS[1] : v >= 3 ? MOODS[2] : MOODS[3]);
const bodyOf = (j) => j.text ?? [j.wins, j.gratitude, j.reflection].filter(Boolean).join(' · ');

// Mood over the last 30 days: one bar per day, the day's average mood.
function MoodTrend({ journal }) {
  const days = Array.from({ length: 30 }, (_, i) => dayjs().subtract(29 - i, 'day'));
  const byDay = {};
  journal.forEach((j) => { (byDay[j.date] ??= []).push(j.mood ?? 3); });
  const avg = (k) => (byDay[k] ? byDay[k].reduce((a, b) => a + b, 0) / byDay[k].length : null);
  const all = days.map((d) => avg(d.format('YYYY-MM-DD'))).filter((v) => v != null);
  if (all.length < 2) return null;
  const mean = all.reduce((a, b) => a + b, 0) / all.length;
  return (
    <Box className="glass" p="md" style={{ borderRadius: 16 }}>
      <Group justify="space-between" mb={8}>
        <Text fw={700} fz={14}>Mood, last 30 days</Text>
        <Text fz={12} c="dimmed">average {moodOf(Math.round(mean)).label}</Text>
      </Group>
      <Group gap={3} align="flex-end" h={48} wrap="nowrap">
        {days.map((d) => {
          const v = avg(d.format('YYYY-MM-DD'));
          return (
            <Tooltip key={d.format('YYYY-MM-DD')} label={`${d.format('MMM D')}${v ? ` — ${moodOf(Math.round(v)).label}` : ' — no entry'}`} openDelay={150}>
              <Box style={{ flex: 1, height: v ? `${(v / 5) * 100}%` : 4, borderRadius: 3, background: v ? moodOf(Math.round(v)).color : 'rgba(20,60,40,0.08)' }} />
            </Tooltip>
          );
        })}
      </Group>
    </Box>
  );
}

export default function JournalPanel() {
  const { journal, addJournalEntry, deleteJournalEntry, updateJournalEntry, tasks, habits } = useStore();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // { id, text }
  const [text, setText] = useState('');
  const [mood, setMood] = useState(4);
  const [drafting, setDrafting] = useState(false);

  const save = () => {
    if (!text.trim()) return;
    addJournalEntry({ text: text.trim(), mood });
    setText('');
    setMood(4);
  };

  // Innovative: let the local AI draft today's recap from what actually happened.
  const draftWithAI = async () => {
    setDrafting(true);
    try {
      const state = useStore.getState();
      const ai = await resolveAI(state);
      if (!ai.ok) {
        notifications.show({ color: 'orange', title: 'AI model not reachable', message: 'Connect an AI provider in Settings → AI brain to draft recaps automatically.' });
        return;
      }
      const todayKey = dayjs().format('YYYY-MM-DD');
      const done = tasks.filter((t) => t.completedAt && dayjs(t.completedAt).isSame(dayjs(), 'day')).map((t) => t.title);
      const kept = habits.filter((h) => h.log[todayKey]).map((h) => h.name);
      const draft = await streamChat({
        endpoint: ai.endpoint, model: ai.model, apiKey: ai.apiKey,
        onToken: (t) => setText(t),
        messages: [
          { role: 'system', content: 'Write a 2-3 sentence first-person daily journal recap. Warm, honest, plain text, no emojis, no lists.' },
          { role: 'user', content: `Draft my recap for today. Completed tasks: ${done.join('; ') || 'none'}. Habits kept: ${kept.join('; ') || 'none'}.` },
        ],
      });
      setText(draft.trim());
    } catch (e) {
      notifications.show({ color: 'red', title: 'Draft failed', message: e.message });
    } finally {
      setDrafting(false);
    }
  };

  const q = search.trim().toLowerCase();
  const entries = [...journal]
    .filter((j) => !q || bodyOf(j).toLowerCase().includes(q))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.ts ?? 0) - (a.ts ?? 0));

  // days in a row with an entry, up to today (or yesterday if today is still blank)
  const written = new Set(journal.map((j) => j.date));
  let streak = 0;
  for (let i = written.has(dayjs().format('YYYY-MM-DD')) ? 0 : 1; written.has(dayjs().subtract(i, 'day').format('YYYY-MM-DD')); i++) streak++;
  // on this day: a month ago, and the same date in earlier years
  const lookBack = journal.filter((j) => j.date === dayjs().subtract(1, 'month').format('YYYY-MM-DD') || (j.date.slice(5) === dayjs().format('MM-DD') && j.date < dayjs().format('YYYY-MM-DD')));

  return (
    <Stack gap="md">
      <Box className="glass" p="lg" style={{ borderRadius: 18 }}>
        <Textarea
          variant="unstyled" autosize minRows={3}
          placeholder="What happened? What did you notice? Wins, worries, ideas…"
          value={text} onChange={(e) => setText(e.currentTarget.value)}
          styles={{ input: { fontSize: 14.5, lineHeight: 1.6 } }}
        />
        <Group justify="space-between" mt="md" wrap="wrap" gap="sm">
          <Group gap={8}>
            {MOODS.map((m) => {
              const MIcon = m.icon;
              const active = mood === m.value;
              return (
                <Button
                  key={m.value} size="xs" radius="xl"
                  variant={active ? 'filled' : 'default'}
                  color={active ? 'forest' : undefined}
                  leftSection={<MIcon size={16} color={active ? '#fff' : m.color} />}
                  onClick={() => setMood(m.value)}
                >
                  {m.label}
                </Button>
              );
            })}
          </Group>
          <Group gap={8}>
            <Tooltip label="Let AI draft today's recap from your completed tasks & habits">
              <ActionIcon size={36} radius="xl" variant="light" color="forest" loading={drafting} onClick={draftWithAI}>
                <IconSparkles size={17} />
              </ActionIcon>
            </Tooltip>
            <Button radius="xl" color="forest" onClick={save} disabled={!text.trim()}>
              Save entry
            </Button>
          </Group>
        </Group>
      </Box>

      {journal.length > 0 && (
        <Group gap="xs">
          <Badge size="lg" radius="xl" variant="light" color={streak ? 'orange' : 'gray'} leftSection={<IconFlame size={13} />}>{streak}-day writing streak</Badge>
          <Badge size="lg" radius="xl" variant="light" color="gray">{journal.length} entries</Badge>
          <TextInput size="xs" radius="xl" placeholder="Search your journal…" leftSection={<IconSearch size={13} />} value={search} onChange={(e) => setSearch(e.currentTarget.value)} style={{ flex: 1, minWidth: 160 }} />
        </Group>
      )}

      {!q && <MoodTrend journal={journal} />}

      {!q && lookBack.map((j) => (
        <Box key={`back-${j.id}`} p="md" style={{ borderRadius: 16, background: 'rgba(112,72,232,0.06)', border: '1px solid rgba(112,72,232,0.15)' }}>
          <Group gap={6} mb={4}><IconHistory size={14} color="#7048e8" /><Text fz={12} fw={700} c="#7048e8">On this day · {dayjs(j.date).format('D MMM YYYY')}</Text></Group>
          <Text fz={13.5} lh={1.5}>{bodyOf(j)}</Text>
        </Box>
      ))}

      {entries.length === 0 && q && <Text fz={13} c="dimmed" ta="center">No entry mentions “{search.trim()}”.</Text>}
      {journal.length === 0 && (
        <EmptyState kind="journal" color="#7048e8" title="No entries yet" hint="One honest line a day compounds into your monthly story." />
      )}

      <Stack gap={10}>
        {entries.map((j) => {
          const m = moodOf(j.mood);
          const MIcon = m.icon;
          const body = bodyOf(j);
          if (!body) return null;
          return (
            <Box key={j.id} className="glass" p="md" style={{ borderRadius: 16 }}>
              <Group align="flex-start" gap={12} wrap="nowrap">
                <ThemeIcon size={40} radius="xl" variant="light" style={{ color: m.color, background: `${m.color}18` }}>
                  <MIcon size={24} />
                </ThemeIcon>
                <Box style={{ flex: 1 }}>
                  <Group justify="space-between" mb={2}>
                    <Text fz={12.5} c="dimmed" fw={600}>
                      {dayjs(j.date).format('D MMM')} · {m.label}
                    </Text>
                    <Group gap={6}>
                      <ActionIcon size="sm" variant="subtle" color="gray" onClick={() => setEditing({ id: j.id, text: body, mood: j.mood ?? 3 })} aria-label="Edit entry">
                        <IconPencil size={13} />
                      </ActionIcon>
                      <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Delete entry" onClick={() => window.confirm('Delete this journal entry?') && deleteJournalEntry(j.id)}>
                        <IconTrash size={13} />
                      </ActionIcon>
                    </Group>
                  </Group>
                  {editing?.id === j.id ? (
                    <Stack gap={6}>
                      <Textarea autosize minRows={2} radius="md" value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.currentTarget.value })} data-autofocus />
                      <Group justify="space-between">
                        <Group gap={4}>
                          {MOODS.map((m) => { const MI = m.icon; return <ActionIcon key={m.value} size="sm" radius="xl" variant={editing.mood === m.value ? 'filled' : 'subtle'} color="forest" onClick={() => setEditing({ ...editing, mood: m.value })} aria-label={m.label}><MI size={15} /></ActionIcon>; })}
                        </Group>
                        <Group gap={4}>
                          <Button size="compact-xs" variant="subtle" color="gray" radius="xl" onClick={() => setEditing(null)}>Cancel</Button>
                          <Button size="compact-xs" color="forest" radius="xl" disabled={!editing.text.trim()} onClick={() => { updateJournalEntry(j.id, { text: editing.text.trim(), mood: editing.mood }); setEditing(null); }}>Save</Button>
                        </Group>
                      </Group>
                    </Stack>
                  ) : (
                    <Text fz={14} lh={1.55} style={{ whiteSpace: 'pre-line' }}>{body}</Text>
                  )}
                </Box>
              </Group>
            </Box>
          );
        })}
      </Stack>
    </Stack>
  );
}
