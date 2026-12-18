// Habits: tick the last 7 days, a weekly goal ("5 times a week"), current and
// best streaks, a 12-week history, edit and archive.
import { useState } from 'react';
import { Stack, Group, Text, ActionIcon, TextInput, Button, Box, RingProgress, Tooltip, ThemeIcon, Menu, Modal, Slider, Badge, Switch } from '@mantine/core';
import { IconPlus, IconTrash, IconFlame, IconDots, IconPencil, IconArchive, IconArchiveOff, IconTrophy } from '@tabler/icons-react';
import dayjs from 'dayjs';
import { useStore } from '../../store/useStore';
import EmptyState from '../../shared/EmptyState';
import { HABIT_ICONS, habitIcon } from '../../shared/icons';

const key = (d) => d.format('YYYY-MM-DD');

function habitStats(h, now = dayjs()) {
  let streak = 0;
  for (let i = 0; i < 1000; i++) {
    if (h.log[key(now.subtract(i, 'day'))]) streak++;
    else if (i === 0) continue; // today not done yet doesn't break the streak
    else break;
  }
  const days = Object.keys(h.log).filter((k) => h.log[k]).sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const k of days) {
    run = prev && dayjs(k).diff(prev, 'day') === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = dayjs(k);
  }
  const weekStart = now.startOf('week');
  const thisWeek = Array.from({ length: 7 }, (_, i) => weekStart.add(i, 'day')).filter((d) => h.log[key(d)]).length;
  const last30 = Array.from({ length: 30 }, (_, i) => key(now.subtract(i, 'day'))).filter((k) => h.log[k]).length;
  return { streak, best: Math.max(best, streak), thisWeek, rate: Math.round((last30 / 30) * 100), total: days.length };
}

function IconPicker({ value, onChange }) {
  return (
    <Group gap={4} wrap="wrap">
      {Object.entries(HABIT_ICONS).map(([k, Icon]) => (
        <Tooltip key={k} label={k}>
          <ActionIcon size="md" radius="xl" variant={value === k ? 'filled' : 'subtle'} color="forest" onClick={() => onChange(k)} aria-label={k}>
            <Icon size={16} />
          </ActionIcon>
        </Tooltip>
      ))}
    </Group>
  );
}

function EditHabit({ habit, onClose }) {
  const { updateHabit } = useStore();
  const [form, setForm] = useState({ name: habit.name, icon: habit.icon, target: habit.target ?? 7 });
  return (
    <Stack gap="sm">
      <TextInput radius="md" label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.currentTarget.value })} data-autofocus />
      <div><Text fz={13} fw={500} mb={4}>Icon</Text><IconPicker value={form.icon} onChange={(icon) => setForm({ ...form, icon })} /></div>
      <div>
        <Text fz={13} fw={500}>Goal: {form.target === 7 ? 'every day' : `${form.target} days a week`}</Text>
        <Slider min={1} max={7} step={1} value={form.target} onChange={(target) => setForm({ ...form, target })} color="forest" marks={[1, 2, 3, 4, 5, 6, 7].map((v) => ({ value: v, label: String(v) }))} mb="lg" />
      </div>
      <Button color="forest" radius="xl" disabled={!form.name.trim()} onClick={() => { updateHabit(habit.id, { ...form, name: form.name.trim() }); onClose(); }}>Save</Button>
    </Stack>
  );
}

function History({ h }) {
  const end = dayjs().endOf('week');
  const weeks = Array.from({ length: 12 }, (_, w) => Array.from({ length: 7 }, (_, d) => end.subtract(11 - w, 'week').startOf('week').add(d, 'day')));
  return (
    <Group gap={3} wrap="nowrap" mt={10} style={{ overflowX: 'auto' }} aria-label="Last 12 weeks">
      {weeks.map((days, i) => (
        <Stack key={i} gap={3}>
          {days.map((d) => (
            <Tooltip key={key(d)} label={`${d.format('ddd, MMM D')}${h.log[key(d)] ? ' — done' : ''}`} openDelay={200}>
              <Box w={11} h={11} style={{ borderRadius: 3, background: d.isAfter(dayjs(), 'day') ? 'transparent' : h.log[key(d)] ? '#1b5a38' : 'rgba(20,60,40,0.08)' }} />
            </Tooltip>
          ))}
        </Stack>
      ))}
    </Group>
  );
}

function HabitCard({ h }) {
  const { toggleHabit, deleteHabit, updateHabit } = useStore();
  const [editing, setEditing] = useState(false);
  const [history, setHistory] = useState(false);
  const HIcon = habitIcon(h.icon);
  const s = habitStats(h);
  const target = h.target ?? 7;
  const weekPct = Math.min(100, Math.round((s.thisWeek / target) * 100));
  const days = Array.from({ length: 7 }, (_, i) => dayjs().subtract(6 - i, 'day'));

  return (
    <Box className="glass" p="md" style={{ borderRadius: 16, opacity: h.archived ? 0.6 : 1 }}>
      <Group justify="space-between" mb={10} wrap="nowrap">
        <Group gap={10} wrap="nowrap" style={{ minWidth: 0 }}>
          <ThemeIcon size={38} radius="xl" variant="light" color="forest"><HIcon size={20} /></ThemeIcon>
          <div style={{ minWidth: 0 }}>
            <Text fw={700} fz={14.5} truncate>{h.name}</Text>
            <Group gap={8}>
              <Group gap={3}><IconFlame size={13} color="#e8590c" /><Text fz={12} c="dimmed">{s.streak}-day streak</Text></Group>
              <Group gap={3}><IconTrophy size={12} color="#f08c00" /><Text fz={12} c="dimmed">best {s.best}</Text></Group>
              <Text fz={12} c="dimmed">· {s.rate}% last 30 days</Text>
            </Group>
          </div>
        </Group>
        <Group gap={6} wrap="nowrap">
          <Tooltip label={`This week: ${s.thisWeek} of ${target}`}>
            <RingProgress size={46} thickness={5} roundCaps sections={[{ value: weekPct, color: weekPct >= 100 ? '#0D2D1C' : weekPct >= 50 ? '#f08c00' : '#e03131' }]}
              label={<Text fz={10} fw={800} ta="center">{s.thisWeek}/{target}</Text>} />
          </Tooltip>
          <Menu position="bottom-end" radius="md">
            <Menu.Target><ActionIcon variant="subtle" color="gray" aria-label="Habit options"><IconDots size={16} /></ActionIcon></Menu.Target>
            <Menu.Dropdown>
              <Menu.Item leftSection={<IconPencil size={14} />} onClick={() => setEditing(true)}>Edit</Menu.Item>
              <Menu.Item onClick={() => setHistory((v) => !v)}>{history ? 'Hide' : 'Show'} 12-week history</Menu.Item>
              <Menu.Item leftSection={h.archived ? <IconArchiveOff size={14} /> : <IconArchive size={14} />} onClick={() => updateHabit(h.id, { archived: !h.archived })}>{h.archived ? 'Bring back' : 'Archive'}</Menu.Item>
              <Menu.Divider />
              <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={() => window.confirm(`Delete "${h.name}" and its history?`) && deleteHabit(h.id)}>Delete</Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </Group>
      </Group>
      <Group gap={6} justify="space-between">
        {days.map((d) => {
          const done = !!h.log[key(d)];
          const isToday = d.isSame(dayjs(), 'day');
          return (
            <Tooltip key={key(d)} label={d.format('ddd, MMM D')}>
              <Box
                onClick={() => toggleHabit(h.id, key(d))}
                role="checkbox" aria-checked={done} aria-label={`${h.name} on ${d.format('ddd, MMM D')}`}
                style={{
                  width: 40, height: 48, borderRadius: 12, cursor: 'pointer',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  background: done ? 'linear-gradient(135deg,#0D2D1C,#1b5a38)' : 'rgba(255,255,255,0.5)',
                  border: isToday ? '2px solid #1b5a38' : '1px solid rgba(20,60,40,0.15)',
                  color: done ? '#fff' : '#334', transition: 'all 140ms ease',
                }}
              >
                <Text fz={10} fw={600} opacity={0.8}>{d.format('dd')}</Text>
                <Text fz={13} fw={800}>{d.format('D')}</Text>
              </Box>
            </Tooltip>
          );
        })}
      </Group>
      {history && <History h={h} />}
      <Modal opened={editing} onClose={() => setEditing(false)} radius="xl" title={<Text fw={700}>Edit habit</Text>}>
        {editing && <EditHabit habit={h} onClose={() => setEditing(false)} />}
      </Modal>
    </Box>
  );
}

export default function HabitsPanel() {
  const { habits, addHabit } = useStore();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('spark');
  const [target, setTarget] = useState(7);
  const [showArchived, setShowArchived] = useState(false);

  const active = habits.filter((h) => !h.archived);
  const archived = habits.filter((h) => h.archived);
  const today = dayjs().format('YYYY-MM-DD');
  const doneToday = active.filter((h) => h.log[today]).length;

  const add = () => {
    if (!name.trim()) return;
    addHabit({ name: name.trim(), icon, target });
    setName('');
  };

  return (
    <Stack gap="md">
      <Box className="glass" p="sm" style={{ borderRadius: 16 }}>
        <Box mb="xs"><IconPicker value={icon} onChange={setIcon} /></Box>
        <Group gap="xs" wrap="nowrap">
          <TextInput
            style={{ flex: 1 }} radius="xl" placeholder="New habit…" value={name}
            onChange={(e) => setName(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && add()}
          />
          <Menu radius="md">
            <Menu.Target><Button radius="xl" variant="light" color="gray">{target === 7 ? 'Daily' : `${target}×/week`}</Button></Menu.Target>
            <Menu.Dropdown>{[7, 6, 5, 4, 3, 2, 1].map((v) => <Menu.Item key={v} onClick={() => setTarget(v)}>{v === 7 ? 'Every day' : `${v} days a week`}</Menu.Item>)}</Menu.Dropdown>
          </Menu>
          <Button radius="xl" leftSection={<IconPlus size={15} />} onClick={add}>Add</Button>
        </Group>
      </Box>

      {active.length > 0 && (
        <Group gap="xs">
          <Badge size="lg" radius="xl" variant="light" color={doneToday === active.length ? 'green' : 'gray'}>{doneToday}/{active.length} done today</Badge>
          {archived.length > 0 && <Switch size="xs" color="forest" label={`Show archived (${archived.length})`} checked={showArchived} onChange={(e) => setShowArchived(e.currentTarget.checked)} />}
        </Group>
      )}

      {habits.length === 0 && <EmptyState kind="habits" color="#0ca678" title="Build your streaks" hint="Add a habit above — or tell Myth AI “I want to walk 5 days a week”." />}

      {active.map((h) => <HabitCard key={h.id} h={h} />)}
      {(showArchived || !active.length) && archived.map((h) => <HabitCard key={h.id} h={h} />)}
    </Stack>
  );
}
