// The Tasks dashboard: this week against your goal, a 30-day chart of what
// got done, the task to do now with a timer, focus time per day, progress per
// project, the week timeline, who you're waiting on and what you finished.
import { useEffect, useState } from 'react';
import { Group, Text, Box, Button, ActionIcon, Progress, RingProgress, Tooltip, Avatar, Stack, NumberInput, Popover, Badge, Checkbox } from '@mantine/core';
import { BarChart } from '@mantine/charts';
import { notifications } from '@mantine/notifications';
import {
  IconPlayerPlay, IconPlayerStop, IconTarget, IconFlame, IconClockHour4, IconChecks, IconFolder, IconArrowUpRight, IconUserPause, IconPencil, IconCircleCheck, IconSparkles,
} from '@tabler/icons-react';
import dayjs from 'dayjs';
import { useStore } from '../../store/useStore';
import { useUI } from '../../store/useUI';
import { completionsByDay, weekSummary, projectProgress, waitingOn, focusTask } from '../../ai/insights/taskStats';
import { fmtEstimate } from '../../ai/capture/taskQuickAdd';
import TaskWeek from './TaskWeek';
import { sortTasks } from './taskViews';

const GREEN = 'linear-gradient(150deg,#0D2D1C 0%,#1b5a38 70%,#2f7a4f 100%)';
const ORANGE = 'linear-gradient(150deg,#f08c00 0%,#e8590c 100%)';
const card = { borderRadius: 22, background: '#fff', border: '1px solid #e9eeeb', boxShadow: '0 6px 22px rgba(13,45,28,0.06)' };
const hours = (m) => (m >= 60 ? `${(m / 60).toFixed(m % 60 ? 1 : 0)}h` : `${m}m`);
const initials = (name) => name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

// capsule bars across the top (open, goal, on time, focus)
function Capsules({ w }) {
  const items = [
    { label: 'Weekly goal', pct: w.goalPct, text: `${w.done}/${w.goal}`, color: '#0D2D1C' },
    { label: 'On time', pct: w.onTime ?? 0, text: w.onTime == null ? '—' : `${w.onTime}%`, color: '#1b5a38' },
    { label: 'Focus this week', pct: Math.min(100, Math.round((w.focusMinutes / (20 * 60)) * 100)), text: hours(w.focusMinutes), color: '#2f7a4f' },
  ];
  return (
    <Group gap={10} wrap="wrap" style={{ flex: 1 }}>
      {items.map((it) => (
        <Box key={it.label} style={{ flex: 1, minWidth: 150 }}>
          <Text fz={11.5} c="dimmed" fw={600} mb={4}>{it.label}</Text>
          <Box style={{ position: 'relative', height: 30, borderRadius: 999, background: 'repeating-linear-gradient(135deg,#eef2ef 0 6px,#f6f8f7 6px 12px)', overflow: 'hidden' }}>
            <Box style={{ position: 'absolute', inset: 0, width: `${Math.max(it.pct, 14)}%`, borderRadius: 999, background: it.color, transition: 'width 400ms ease' }} />
            <Text fz={12} fw={800} c="white" style={{ position: 'absolute', left: 12, top: 6 }}>{it.text}</Text>
          </Box>
        </Box>
      ))}
    </Group>
  );
}

function BigNumber({ n, label, icon, color }) {
  const Icon = icon;
  return (
    <Group gap={8} wrap="nowrap" align="flex-end">
      <Box style={{ width: 30, height: 30, borderRadius: 999, background: `${color}14`, display: 'grid', placeItems: 'center' }}><Icon size={15} color={color} /></Box>
      <div>
        <Text fz={34} fw={300} lh={1} c={color}>{n}</Text>
        <Text fz={11} c="dimmed" fw={600}>{label}</Text>
      </div>
    </Group>
  );
}

function GoalEditor({ goal }) {
  const setSettings = useStore((s) => s.setSettings);
  const [v, setV] = useState(goal);
  return (
    <Popover radius="lg" shadow="md" withArrow>
      <Popover.Target><ActionIcon size="sm" radius="xl" variant="light" color="forest" aria-label="Change weekly goal"><IconPencil size={12} /></ActionIcon></Popover.Target>
      <Popover.Dropdown>
        <Text fz={12.5} fw={700} mb={6}>Tasks to finish each week</Text>
        <Group gap={6}>
          <NumberInput size="xs" radius="md" w={90} min={1} max={200} value={v} onChange={setV} />
          <Button size="xs" radius="xl" color="forest" onClick={() => Number(v) > 0 && setSettings({ taskWeeklyGoal: Number(v) })}>Save</Button>
        </Group>
      </Popover.Dropdown>
    </Popover>
  );
}

// The Overview card: tasks added vs finished per day (7 or 30 days) as
// columns, the total finished against the period before, and the week's
// focus time, finished count and goal.
function Overview({ tasks, w }) {
  const [range, setRange] = useState(7);
  const data = completionsByDay(tasks, range);
  const before = completionsByDay(tasks, range * 2).slice(0, range);
  const finished = data.reduce((a, d) => a + d.done, 0);
  const added = data.reduce((a, d) => a + d.added, 0);
  const prev = before.reduce((a, d) => a + d.done, 0);
  const max = Math.max(1, ...data.map((d) => Math.max(d.done, d.added)));
  const empty = !finished && !added;
  const top = Math.max(2, Math.ceil(max / 2) * 2); // a round top for the scale
  const delta = finished - prev;
  const best = data.reduce((x, d) => (d.done > x.done ? d : x), data[0]);
  const showLabel = (i) => (range === 7 ? true : i % 5 === 4 || i === data.length - 1);

  return (
    <Box p="lg" style={{ borderRadius: 26, background: GREEN, color: '#fff', boxShadow: '0 18px 40px rgba(13,45,28,0.28)', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <div>
          <Text fz={12} fw={700} tt="uppercase" lts={0.8} c="rgba(255,255,255,0.65)">Overview</Text>
          <Group gap={10} align="baseline" mt={2}>
            <Text fz={40} fw={800} lh={1} c="white">{finished}</Text>
            <Text fz={14} fw={600} c="rgba(255,255,255,0.8)">finished · {added} added</Text>
          </Group>
          <Text fz={12} mt={6} c="rgba(255,255,255,0.75)">
            {prev || finished
              ? <><Text span fw={800} c={delta >= 0 ? '#b2f2bb' : '#ffc9c9'}>{delta >= 0 ? '▲' : '▼'} {Math.abs(delta)}</Text> vs the {range} days before{best?.done ? ` · best day ${best.label} (${best.done})` : ''}</>
              : `Nothing finished in the last ${range} days yet`}
          </Text>
        </div>
        <Box p={3} style={{ borderRadius: 999, background: 'rgba(255,255,255,0.14)', display: 'flex', flexShrink: 0 }}>
          {[7, 30].map((r) => (
            <button key={r} type="button" onClick={() => setRange(r)} aria-pressed={range === r}
              style={{ border: 0, cursor: 'pointer', borderRadius: 999, padding: '6px 12px', fontSize: 12, fontWeight: 800, background: range === r ? '#fff' : 'transparent', color: range === r ? '#0D2D1C' : 'rgba(255,255,255,0.8)' }}>
              {r} days
            </button>
          ))}
        </Box>
      </Group>

      <Box style={{ flex: 1, minHeight: 170, display: 'flex', flexDirection: 'column', position: 'relative' }}>
        <Box style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'flex-end', gap: range === 7 ? 14 : 4, paddingLeft: 22 }}>
          {[top, top / 2, 0].map((v, i) => (
            <Box key={v} style={{ position: 'absolute', left: 0, right: 0, top: `${i * 50}%`, borderTop: i === 2 ? '1px solid rgba(255,255,255,0.25)' : '1px dashed rgba(255,255,255,0.14)' }}>
              {!empty && <Text fz={10} c="rgba(255,255,255,0.5)" style={{ position: 'absolute', left: 0, top: -7 }}>{v}</Text>}
            </Box>
          ))}
          {data.map((d, i) => {
            const today = i === data.length - 1;
            const h = (n) => (empty ? 6 + ((i * 37) % 5) * 6 : n ? Math.max(6, (n / top) * 100) : 0);
            return (
              <Tooltip key={d.date} label={`${dayjs(d.date).format('ddd, MMM D')} — ${d.done} finished, ${d.added} added`} disabled={empty} withArrow>
                <Box style={{ flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: range === 7 ? 4 : 1, position: 'relative', zIndex: 1, cursor: empty ? 'default' : 'pointer' }}>
                  <Box style={{ width: range === 7 ? '34%' : '45%', maxWidth: 16, height: empty ? `${h(0)}%` : `${h(d.added)}%`, borderRadius: 6, background: 'rgba(255,255,255,0.22)' }} />
                  <Box style={{ width: range === 7 ? '34%' : '45%', maxWidth: 16, height: empty ? `${h(0) * 0.6}%` : `${h(d.done)}%`, borderRadius: 6, background: empty ? 'rgba(255,255,255,0.12)' : today ? '#f59f00' : '#fff', boxShadow: !empty && d.done ? '0 4px 12px rgba(0,0,0,0.18)' : undefined, transition: 'height 300ms ease' }} />
                </Box>
              </Tooltip>
            );
          })}
          {empty && (
            <Box style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', zIndex: 2, pointerEvents: 'none' }}>
              <Box px="md" py={8} style={{ borderRadius: 999, background: 'rgba(13,45,28,0.55)', border: '1px solid rgba(255,255,255,0.2)' }}>
                <Text fz={12.5} fw={600} c="white">Add and finish tasks — your days fill in here</Text>
              </Box>
            </Box>
          )}
        </Box>
        <Box style={{ display: 'flex', gap: range === 7 ? 14 : 4, paddingLeft: 22, marginTop: 6 }}>
          {data.map((d, i) => (
            <Text key={d.date} fz={10.5} fw={i === data.length - 1 ? 800 : 500} c={i === data.length - 1 ? 'white' : 'rgba(255,255,255,0.6)'} ta="center" style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'visible' }}>
              {showLabel(i) ? (range === 7 ? (i === data.length - 1 ? 'Today' : dayjs(d.date).format('ddd')) : dayjs(d.date).format('MMM D')) : ''}
            </Text>
          ))}
        </Box>
        <Group gap={14} mt={8} pl={22}>
          <Group gap={5}><Box w={10} h={10} style={{ borderRadius: 3, background: '#fff' }} /><Text fz={11} c="rgba(255,255,255,0.75)">Finished</Text></Group>
          <Group gap={5}><Box w={10} h={10} style={{ borderRadius: 3, background: 'rgba(255,255,255,0.3)' }} /><Text fz={11} c="rgba(255,255,255,0.75)">Added</Text></Group>
          <Group gap={5}><Box w={10} h={10} style={{ borderRadius: 3, background: '#f59f00' }} /><Text fz={11} c="rgba(255,255,255,0.75)">Today</Text></Group>
        </Group>
      </Box>

      <Box style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 10 }}>
        <Box p="sm" style={{ borderRadius: 18, background: 'rgba(255,255,255,0.1)' }}>
          <Group gap={6}><IconClockHour4 size={14} color="rgba(255,255,255,0.75)" /><Text fz={11.5} fw={600} c="rgba(255,255,255,0.75)">Focus time</Text></Group>
          <Text fz={24} fw={800} c="white" lh={1.25}>{hours(w.focusMinutes)}</Text>
          <Text fz={11} c="rgba(255,255,255,0.6)">this week, from Track</Text>
        </Box>
        <Box p="sm" style={{ borderRadius: 18, background: 'rgba(255,255,255,0.1)' }}>
          <Group gap={6}><IconChecks size={14} color="rgba(255,255,255,0.75)" /><Text fz={11.5} fw={600} c="rgba(255,255,255,0.75)">This week</Text></Group>
          <Text fz={24} fw={800} c="white" lh={1.25}>{w.done}<Text span fz={13} fw={600} c="rgba(255,255,255,0.6)"> done</Text></Text>
          <Text fz={11} c="rgba(255,255,255,0.6)">{w.doneLast ? `${w.done >= w.doneLast ? '+' : ''}${w.done - w.doneLast} vs last week` : 'Monday to Sunday'}</Text>
        </Box>
        <Box p="sm" style={{ borderRadius: 18, background: '#fff', color: '#0D2D1C' }}>
          <Group gap={6} justify="space-between" wrap="nowrap">
            <Group gap={6} wrap="nowrap"><IconTarget size={14} color="#1b5a38" /><Text fz={11.5} fw={700} c="#1b5a38">Weekly goal</Text></Group>
            <GoalEditor goal={w.goal} />
          </Group>
          <Text fz={24} fw={800} lh={1.25}>{w.done}<Text span fz={13} fw={600} c="dimmed"> / {w.goal}</Text></Text>
          <Progress value={w.goalPct} color="forest" radius="xl" size={6} mt={4} aria-label="Weekly goal reached" />
        </Box>
      </Box>
    </Box>
  );
}

function FocusNow({ task }) {
  const { startWorkTimer, updateTask, completeTask, projects, worklogTimer } = useStore();
  const openAssistant = useUI((s) => s.openAssistant);
  if (!task) {
    return (
      <Box p="lg" style={{ borderRadius: 26, background: ORANGE, color: '#fff' }}>
        <Text fw={800} fz={17} c="white">All clear</Text>
        <Text fz={12.5} c="rgba(255,255,255,0.85)" mt={4}>Nothing open needs you right now.</Text>
        <Button mt="md" size="xs" radius="xl" variant="white" color="orange" leftSection={<IconSparkles size={13} />} onClick={() => openAssistant('What should I work on next?')}>Ask Myth</Button>
      </Box>
    );
  }
  const late = task.due && task.due < dayjs().format('YYYY-MM-DD');
  const timing = worklogTimer?.taskId === task.id;
  return (
    <Box p="lg" style={{ borderRadius: 26, background: ORANGE, color: '#fff', boxShadow: '0 14px 34px rgba(232,89,12,0.28)' }}>
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Box style={{ width: 46, height: 46, borderRadius: 14, background: 'rgba(255,255,255,0.22)', display: 'grid', placeItems: 'center' }}><IconTarget size={24} color="#fff" /></Box>
        <Text fz={11} fw={800} tt="uppercase" lts={0.8} c="rgba(255,255,255,0.85)">Do this now</Text>
      </Group>
      <Text fw={800} fz={18} c="white" mt="sm" lh={1.25} lineClamp={2}>{task.title}</Text>
      <Text fz={12} c="rgba(255,255,255,0.85)" mt={4}>
        {late ? `Overdue since ${dayjs(task.due).format('MMM D')}` : task.due ? `Due ${dayjs(task.due).format('ddd, MMM D')}` : 'No date'}
        {task.estimate ? ` · ~${fmtEstimate(task.estimate)}` : ''} · priority {task.priority}
      </Text>
      <Group gap={6} mt="md">
        {!timing && (
          <Button size="xs" radius="xl" variant="white" color="orange" leftSection={<IconPlayerPlay size={13} />} onClick={() => {
            const p = projects.find((x) => x.id === task.projectId);
            startWorkTimer({ title: task.title, taskId: task.id, projectId: task.projectId ?? null, project: p?.name ?? '' });
            if (task.status === 'todo') updateTask(task.id, { status: 'doing' });
          }}>Start</Button>
        )}
        <Button size="xs" radius="xl" variant="outline" color="white" style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.7)' }} leftSection={<IconChecks size={13} />}
          onClick={() => { completeTask(task.id); notifications.show({ color: 'green', message: `"${task.title}" done` }); }}>Done</Button>
      </Group>
    </Box>
  );
}

function useTick(on) {
  const [, setN] = useState(0);
  useEffect(() => {
    if (!on) return undefined;
    const t = setInterval(() => setN((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [on]);
}

function TimeTracker({ w }) {
  const { worklogTimer, stopWorkTimer, tasks } = useStore();
  useTick(!!worklogTimer);
  const secs = worklogTimer ? dayjs().diff(dayjs(worklogTimer.startedAt), 'second') : 0;
  const task = worklogTimer?.taskId ? tasks.find((t) => t.id === worklogTimer.taskId) : null;
  const target = (task?.estimate ?? 60) * 60;
  const pct = worklogTimer ? Math.min(100, (secs / target) * 100) : 0;
  const clock = `${String(Math.floor(secs / 3600)).padStart(2, '0')}:${String(Math.floor((secs % 3600) / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  return (
    <Box p="lg" style={card}>
      <Group justify="space-between" mb={4}>
        <Text fw={700} fz={15}>Time tracker</Text>
        <IconClockHour4 size={17} color="#8a9691" />
      </Group>
      <Group justify="center" my={4}>
        <RingProgress size={150} thickness={12} roundCaps sections={[{ value: pct, color: '#1b5a38' }]}
          rootColor="#eef2ef"
          label={<Stack gap={0} align="center"><Text fz={22} fw={800} style={{ fontVariantNumeric: 'tabular-nums' }}>{worklogTimer ? clock : '00:00:00'}</Text><Text fz={11} c="dimmed">{worklogTimer ? (task?.estimate ? `of ~${fmtEstimate(task.estimate)}` : 'working') : 'not running'}</Text></Stack>} />
      </Group>
      <Text fz={12.5} fw={600} ta="center" lineClamp={1} mb={8}>{worklogTimer ? worklogTimer.title : 'Start a task to track it'}</Text>
      {worklogTimer ? (
        <Button fullWidth size="xs" radius="xl" color="red" variant="light" leftSection={<IconPlayerStop size={13} />} onClick={() => { const e = stopWorkTimer(); notifications.show({ color: 'green', message: e ? `Logged ${e.minutes} min to Track` : 'Under a minute — not logged' }); }}>Stop & log</Button>
      ) : (
        <Box mx={-6}>
          <BarChart h={70} data={w.focus.map((d) => ({ day: d.day, hours: +(d.minutes / 60).toFixed(1) }))} dataKey="day" series={[{ name: 'hours', color: '#1b5a38' }]}
            gridAxis="none" withYAxis={false} tickLine="none" barProps={{ radius: 6 }} maxBarWidth={12} />
          <Text fz={11} c="dimmed" ta="center">Focus hours this week · {hours(w.focusMinutes)}</Text>
        </Box>
      )}
    </Box>
  );
}

function ProjectCards({ list, onOpenProjects }) {
  if (!list.length) return null;
  return (
    <div>
      <Group justify="space-between" mb={10}>
        <Text fw={800} fz={15}>Projects in progress</Text>
        <Button size="compact-xs" radius="xl" variant="subtle" rightSection={<IconArrowUpRight size={12} />} onClick={onOpenProjects}>All projects</Button>
      </Group>
      <Box style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '36px 12px', paddingTop: 22 }}>
        {list.slice(0, 6).map((p) => (
          <Box key={p.id} p="md" pt={34} style={{ ...card, position: 'relative', textAlign: 'center' }}>
            <Box style={{ position: 'absolute', top: -22, left: '50%', transform: 'translateX(-50%)', width: 48, height: 48, borderRadius: 14, background: GREEN, display: 'grid', placeItems: 'center', boxShadow: '0 8px 18px rgba(13,45,28,0.3)' }}>
              <IconFolder size={22} color="#fff" />
            </Box>
            <Text fw={800} fz={14.5} truncate>{p.name}</Text>
            <Text fz={11.5} c="dimmed">{p.done} of {p.total} tasks done</Text>
            <Group justify="space-between" mt="sm" mb={4}><Text fz={11.5} fw={600}>Progress</Text><Text fz={11.5} fw={800}>{p.pct}%</Text></Group>
            <Progress value={p.pct} color="forest" radius="xl" size="sm" />
            <Group justify="space-between" mt="sm" wrap="nowrap" gap={6}>
              <Text fz={10.5} c="dimmed" truncate style={{ flex: 1, textAlign: 'left' }}>{p.next ? `Next: ${p.next.title}` : 'No open tasks'}</Text>
              {p.daysLeft != null && <Badge size="sm" radius="xl" variant="light" color={p.daysLeft < 0 ? 'red' : p.daysLeft <= 7 ? 'orange' : 'gray'}>{p.daysLeft < 0 ? `${-p.daysLeft}d late` : p.daysLeft === 0 ? 'due today' : `${p.daysLeft} days left`}</Badge>}
            </Group>
          </Box>
        ))}
      </Box>
    </div>
  );
}

function SideRail({ tasks, people }) {
  const { updateTask, completeTask } = useStore();
  const finished = tasks.filter((t) => t.completedAt).sort((a, b) => b.completedAt.localeCompare(a.completedAt)).slice(0, 6);
  return (
    <Stack gap="md">
      <Box p="md" style={card}>
        <Group gap={6} mb="sm"><IconUserPause size={17} color="#f08c00" /><Text fw={800} fz={15}>Waiting on</Text></Group>
        {!people.length && <Text fz={12} c="dimmed">Nobody. Set “waiting on” on a task and the person shows up here.</Text>}
        <Stack gap={10}>
          {people.map((p) => (
            <Group key={p.name} gap={10} wrap="nowrap" align="flex-start">
              <Avatar radius="xl" size={36} color="orange" variant="light">{initials(p.name)}</Avatar>
              <Box style={{ flex: 1, minWidth: 0 }}>
                <Text fz={13} fw={700} truncate>{p.name}</Text>
                <Text fz={11} c="dimmed" lineClamp={1}>{p.tasks.map((t) => t.title).join(', ')}</Text>
              </Box>
              <Tooltip label="Got it — clear the wait">
                <ActionIcon size="sm" radius="xl" variant="subtle" color="green" onClick={() => p.tasks.forEach((t) => updateTask(t.id, { waitingOn: null }))} aria-label={`No longer waiting on ${p.name}`}><IconCircleCheck size={16} /></ActionIcon>
              </Tooltip>
            </Group>
          ))}
        </Stack>
      </Box>
      <Box p="md" style={card}>
        <Group gap={6} mb="sm"><IconChecks size={17} color="#1b5a38" /><Text fw={800} fz={15}>Recently finished</Text></Group>
        {!finished.length && <Text fz={12} c="dimmed">Finished tasks appear here.</Text>}
        <Stack gap={8}>
          {finished.map((t) => (
            <Group key={t.id} gap={8} wrap="nowrap">
              <IconCircleCheck size={16} color="#1b5a38" style={{ flexShrink: 0 }} />
              <Text fz={12.5} style={{ flex: 1 }} truncate>{t.title}</Text>
              <Tooltip label="Not done — reopen">
                <Text fz={10.5} c="dimmed" style={{ cursor: 'pointer', flexShrink: 0 }} onClick={() => updateTask(t.id, { status: 'todo', completedAt: null })}>{dayjs(t.completedAt).format('MMM D')}</Text>
              </Tooltip>
            </Group>
          ))}
        </Stack>
      </Box>
      <Box p="md" style={card}>
        <Text fw={800} fz={15} mb={6}>Quick wins</Text>
        <Text fz={11.5} c="dimmed" mb="xs">Open tasks of 15 minutes or less.</Text>
        <Stack gap={6}>
          {tasks.filter((t) => t.status !== 'done' && t.estimate && t.estimate <= 15).slice(0, 5).map((t) => (
            <Group key={t.id} gap={8} wrap="nowrap">
              <ActionIcon size="sm" radius="xl" variant="light" color="forest" onClick={() => completeTask(t.id)} aria-label={`Complete ${t.title}`}><IconChecks size={12} /></ActionIcon>
              <Text fz={12.5} truncate>{t.title}</Text>
            </Group>
          ))}
          {!tasks.some((t) => t.status !== 'done' && t.estimate && t.estimate <= 15) && <Text fz={12} c="dimmed">Add “~15m” to a task to see it here.</Text>}
        </Stack>
      </Box>
    </Stack>
  );
}

// the open tasks, soonest first — a task you just added shows up here at once
function YourTasks({ tasks, justAdded, onView }) {
  const { updateTask, completeTask, projects } = useStore();
  const open = sortTasks(tasks.filter((t) => t.status !== 'done'), 'smart');
  const newest = justAdded ? open.find((t) => t.id === justAdded) : null;
  const rows = newest ? [newest, ...open.filter((t) => t.id !== newest.id)] : open;
  const today = dayjs().format('YYYY-MM-DD');
  return (
    <Box p="md" style={card}>
      <Group justify="space-between" mb="sm">
        <Text fw={800} fz={15}>Your tasks <Text span c="dimmed" fw={600} fz={13}>· {open.length} open</Text></Text>
        <Button size="compact-xs" radius="xl" variant="subtle" rightSection={<IconArrowUpRight size={12} />} onClick={() => onView('list')}>Open list</Button>
      </Group>
      {!open.length && <Text fz={12.5} c="dimmed">Nothing open. Add one in the box above.</Text>}
      <Stack gap={2}>
        {rows.slice(0, 8).map((t) => {
          const late = t.due && t.due < today;
          const proj = projects.find((p) => p.id === t.projectId);
          return (
            <Group key={t.id} gap={10} wrap="nowrap" px={8} py={7} style={{ borderRadius: 12, background: t.id === justAdded ? 'rgba(13,45,28,0.07)' : undefined, transition: 'background 600ms' }}>
              <Checkbox size="sm" radius="xl" color="forest" checked={false} onChange={() => completeTask(t.id)} aria-label={`Complete ${t.title}`} />
              <Text fz={13.5} fw={600} style={{ flex: 1 }} truncate>{t.title}</Text>
              {t.id === justAdded && <Badge size="xs" color="forest" variant="filled">New</Badge>}
              {proj && <Badge size="xs" variant="light" color="teal">{proj.name}</Badge>}
              {t.priority >= 4 && <Badge size="xs" variant="light" color="orange">P{t.priority}</Badge>}
              <Text fz={11.5} fw={600} c={late ? 'red' : 'dimmed'} w={74} ta="right" style={{ flexShrink: 0 }}>{t.due ? (t.due === today ? 'Today' : `${late ? 'Late · ' : ''}${dayjs(t.due).format('MMM D')}`) : 'No date'}</Text>
              <Tooltip label="Due today"><ActionIcon size="sm" radius="xl" variant="subtle" color="gray" onClick={() => updateTask(t.id, { due: today })} aria-label={`Move ${t.title} to today`}><IconTarget size={13} /></ActionIcon></Tooltip>
            </Group>
          );
        })}
      </Stack>
      {rows.length > 8 && <Text fz={11.5} c="dimmed" mt={6} ta="center" style={{ cursor: 'pointer' }} onClick={() => onView('list')}>+{rows.length - 8} more in the list</Text>}
    </Box>
  );
}

export default function TaskDashboard({ onView, justAdded = null }) {
  const { tasks, projects, worklog = [], settings } = useStore();
  const setPanel = useUI((s) => s.setPanel);
  const w = weekSummary(tasks, worklog, settings.taskWeeklyGoal ?? 15);
  const people = waitingOn(tasks);

  return (
    <Stack gap="lg">
      <Group align="flex-end" gap="xl" wrap="wrap">
        <Capsules w={w} />
        <Group gap="lg" wrap="nowrap">
          <BigNumber n={w.open} label="Open" icon={IconChecks} color="#0D2D1C" />
          <BigNumber n={w.dueToday} label="Due today" icon={IconTarget} color="#1971c2" />
          <BigNumber n={w.overdue} label="Overdue" icon={IconClockHour4} color={w.overdue ? '#c92a2a' : '#8a9691'} />
          <BigNumber n={w.streak} label="Day streak" icon={IconFlame} color="#e8590c" />
        </Group>
      </Group>

      <Box style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 280px', gap: 18 }} className="task-dash">
        <Stack gap="lg" style={{ minWidth: 0 }}>
          <Box style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr)', gap: 16 }} className="task-dash-top">
            <Overview tasks={tasks} w={w} />
            <Stack gap="md">
              <FocusNow task={focusTask(tasks)} />
              <TimeTracker w={w} />
            </Stack>
          </Box>
          <YourTasks tasks={tasks} justAdded={justAdded} onView={onView} />
          <ProjectCards list={projectProgress(projects, tasks)} onOpenProjects={() => setPanel('projects')} />
          <div>
            <Group justify="space-between" mb={10}>
              <Text fw={800} fz={15}>This week</Text>
              <Button size="compact-xs" radius="xl" variant="subtle" rightSection={<IconArrowUpRight size={12} />} onClick={() => onView('week')}>Open week</Button>
            </Group>
            <TaskWeek tasks={tasks} compact />
          </div>
        </Stack>
        <SideRail tasks={tasks} people={people} />
      </Box>
    </Stack>
  );
}
