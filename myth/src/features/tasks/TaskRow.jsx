// One task in the list: tick it, open it for details (notes, steps, date,
// repeat, status, project, priority, tags, estimate, waiting on), and the
// menu with the shortcuts (plan, timer, break down, duplicate, reschedule).
import { useState } from 'react';
import {
  Stack, Group, Text, Badge, ActionIcon, Checkbox, TextInput, Select, Menu, Rating,
  Textarea, Box, Collapse, Progress, TagsInput,
} from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import {
  IconPlus, IconTrash, IconDots, IconFlag, IconChevronDown, IconRepeat, IconListCheck, IconX,
  IconClock, IconHourglass, IconUserPause, IconPlayerPlay, IconSparkles, IconCopy, IconSunrise, IconPlayerStop,
} from '@tabler/icons-react';
import dayjs from 'dayjs';
import { useStore } from '../../store/useStore';
import { useUI } from '../../store/useUI';
import { fmtEstimate } from '../../ai/capture/taskQuickAdd';
import { STATUSES, REPEATS, ESTIMATES } from './taskViews';

function Steps({ task }) {
  const { addSubtask, toggleSubtask, deleteSubtask } = useStore();
  const [text, setText] = useState('');
  const steps = task.subtasks ?? [];
  const add = () => { if (text.trim()) { addSubtask(task.id, text.trim()); setText(''); } };
  return (
    <Stack gap={4}>
      <Text fz={12} fw={700} c="dimmed">Steps</Text>
      {steps.map((st) => (
        <Group key={st.id} gap={8} wrap="nowrap">
          <Checkbox size="xs" radius="xl" color="forest" checked={st.done} onChange={() => toggleSubtask(task.id, st.id)} aria-label={st.text} />
          <Text fz={13} style={{ flex: 1 }} td={st.done ? 'line-through' : undefined} c={st.done ? 'dimmed' : undefined}>{st.text}</Text>
          <ActionIcon size="xs" variant="subtle" color="gray" onClick={() => deleteSubtask(task.id, st.id)} aria-label="Remove step"><IconX size={11} /></ActionIcon>
        </Group>
      ))}
      <TextInput
        size="xs" radius="md" placeholder="Add a step…" value={text}
        onChange={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && add()}
        rightSection={text.trim() ? <ActionIcon size="sm" variant="subtle" color="forest" onClick={add} aria-label="Add step"><IconPlus size={13} /></ActionIcon> : null}
      />
    </Stack>
  );
}

export function TaskBadges({ task, projects, compact = false }) {
  const proj = projects.find((p) => p.id === task.projectId);
  const late = task.due && task.status !== 'done' && dayjs(task.due).isBefore(dayjs(), 'day');
  const steps = task.subtasks ?? [];
  const stepsDone = steps.filter((s) => s.done).length;
  const status = STATUSES.find((s) => s.value === task.status);
  return (
    <Group gap={5} mt={6}>
      {proj && <Badge size="xs" variant="light" color="teal">{proj.name}</Badge>}
      {task.due && <Badge size="xs" variant="light" color={late ? 'red' : 'gray'}>{late ? 'overdue · ' : ''}{dayjs(task.due).format(compact ? 'MMM D' : 'ddd, MMM D')}</Badge>}
      {task.priority >= 4 && <Badge size="xs" variant="light" color="orange"><IconFlag size={9} style={{ marginRight: 3 }} />P{task.priority}</Badge>}
      {task.waitingOn && <Badge size="xs" variant="light" color="yellow" leftSection={<IconUserPause size={9} />}>{task.waitingOn}</Badge>}
      {task.estimate > 0 && <Badge size="xs" variant="light" color="gray" leftSection={<IconHourglass size={9} />}>{task.spentMinutes ? `${fmtEstimate(task.spentMinutes)} / ` : ''}{fmtEstimate(task.estimate)}</Badge>}
      {!task.estimate && task.spentMinutes > 0 && <Badge size="xs" variant="light" color="gray" leftSection={<IconClock size={9} />}>{fmtEstimate(task.spentMinutes)} spent</Badge>}
      {task.repeat && task.repeat !== 'none' && <Badge size="xs" variant="light" color="grape" leftSection={<IconRepeat size={9} />}>{REPEATS.find((r) => r.value === task.repeat)?.label.replace('Every ', '')}</Badge>}
      {steps.length > 0 && <Badge size="xs" variant="light" color={stepsDone === steps.length ? 'green' : 'blue'} leftSection={<IconListCheck size={9} />}>{stepsDone}/{steps.length}</Badge>}
      {(task.tags ?? []).map((t) => <Badge key={t} size="xs" variant="outline" color="gray">@{t}</Badge>)}
      {!compact && task.status !== 'todo' && task.status !== 'done' && <Badge size="xs" variant="dot" color={status?.color}>{status?.label}</Badge>}
    </Group>
  );
}

export function TaskMenu({ task }) {
  const { updateTask, completeTask, deleteTask, duplicateTask, addPlanItems, startWorkTimer, stopWorkTimer, worklogTimer, projects } = useStore();
  const openAssistant = useUI((s) => s.openAssistant);
  const timing = worklogTimer?.taskId === task.id;
  const due = (d) => updateTask(task.id, { due: d.format('YYYY-MM-DD') });
  return (
    <Menu position="bottom-end" radius="md" width={230}>
      <Menu.Target><ActionIcon variant="subtle" color="gray" aria-label="Task options"><IconDots size={16} /></ActionIcon></Menu.Target>
      <Menu.Dropdown>
        <Menu.Item leftSection={<IconSunrise size={14} />} onClick={() => { addPlanItems([task.title]); notifications.show({ color: 'green', message: `"${task.title}" is on today's plan` }); }}>Add to today's plan</Menu.Item>
        {timing ? (
          <Menu.Item leftSection={<IconPlayerStop size={14} />} onClick={() => stopWorkTimer()}>Stop timer (logs to Track)</Menu.Item>
        ) : (
          <Menu.Item leftSection={<IconPlayerPlay size={14} />} onClick={() => {
            const p = projects.find((x) => x.id === task.projectId);
            startWorkTimer({ title: task.title, taskId: task.id, projectId: task.projectId ?? null, project: p?.name ?? '' });
            if (task.status === 'todo') updateTask(task.id, { status: 'doing' });
            notifications.show({ color: 'green', message: `Timer started for "${task.title}" — stop it here or in Track` });
          }}>Start timer</Menu.Item>
        )}
        <Menu.Item leftSection={<IconSparkles size={14} />} onClick={() => openAssistant(`Break the task "${task.title}" into 3-6 clear steps and add them to it as steps`)}>Break into steps with Myth</Menu.Item>
        <Menu.Divider />
        <Menu.Label>Due</Menu.Label>
        <Menu.Item onClick={() => due(dayjs())}>Today</Menu.Item>
        <Menu.Item onClick={() => due(dayjs().add(1, 'day'))}>Tomorrow</Menu.Item>
        <Menu.Item onClick={() => due(dayjs().day(8))}>Next Monday</Menu.Item>
        <Menu.Item onClick={() => due(dayjs().add(1, 'week'))}>In a week</Menu.Item>
        <Menu.Divider />
        <Menu.Label>Status</Menu.Label>
        {STATUSES.filter((st) => st.value !== task.status).map((st) => (
          <Menu.Item key={st.value} onClick={() => (st.value === 'done' ? completeTask(task.id) : updateTask(task.id, { status: st.value, completedAt: null }))}>{st.label}</Menu.Item>
        ))}
        <Menu.Divider />
        <Menu.Item leftSection={<IconCopy size={14} />} onClick={() => duplicateTask(task.id)}>Duplicate</Menu.Item>
        <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={() => deleteTask(task.id)}>Delete</Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

export default function TaskRow({ task, selecting = false, selected = false, onSelect }) {
  const { updateTask, completeTask, projects, tasks, worklogTimer } = useStore();
  const [open, setOpen] = useState(false);
  const steps = task.subtasks ?? [];
  const stepsDone = steps.filter((s) => s.done).length;
  const allTags = [...new Set(tasks.flatMap((t) => t.tags ?? []))];
  const timing = worklogTimer?.taskId === task.id;

  return (
    <Box className="glass" p="md" style={{ borderRadius: 14, outline: selected ? '2px solid #1b5a38' : undefined }}>
      <Group gap={12} wrap="nowrap" align="flex-start">
        {selecting ? (
          <Checkbox radius="sm" color="forest" size="sm" mt={2} checked={selected} onChange={() => onSelect(task.id)} aria-label={`Select ${task.title}`} />
        ) : (
          <Checkbox
            radius="xl" color="forest" size="sm" mt={2}
            checked={task.status === 'done'}
            onChange={() => (task.status === 'done' ? updateTask(task.id, { status: 'todo', completedAt: null }) : completeTask(task.id))}
            aria-label={`Complete ${task.title}`}
          />
        )}
        <Box style={{ flex: 1, cursor: 'pointer', minWidth: 0 }} onClick={() => (selecting ? onSelect(task.id) : setOpen((o) => !o))}>
          <Group gap={6} wrap="nowrap">
            <Text fz={14.5} fw={600} td={task.status === 'done' ? 'line-through' : undefined} opacity={task.status === 'done' ? 0.55 : 1}>{task.title}</Text>
            {timing && <Badge size="xs" color="red" variant="filled" leftSection={<IconClock size={9} />}>timing</Badge>}
          </Group>
          <TaskBadges task={task} projects={projects} />
          {steps.length > 0 && !open && <Progress value={(stepsDone / steps.length) * 100} size={3} color="forest" mt={8} radius="xl" />}
        </Box>
        {!selecting && (
          <>
            <ActionIcon variant="subtle" color="gray" onClick={() => setOpen((o) => !o)} aria-label="Details">
              <IconChevronDown size={16} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms' }} />
            </ActionIcon>
            <TaskMenu task={task} />
          </>
        )}
      </Group>
      <Collapse expanded={open && !selecting}>
        <Stack gap="sm" mt="sm" pl={34}>
          <TextInput label="Title" size="sm" radius="md" defaultValue={task.title}
            onBlur={(e) => e.currentTarget.value.trim() && updateTask(task.id, { title: e.currentTarget.value.trim() })} />
          <Textarea label="Notes" placeholder="Details, links, what done looks like…" autosize minRows={1} radius="md" size="sm"
            defaultValue={task.desc} onBlur={(e) => updateTask(task.id, { desc: e.currentTarget.value })} />
          <Steps task={task} />
          <Group gap="sm" align="flex-end">
            <DateInput size="xs" radius="md" label="Due" placeholder="No date" clearable w={150} value={task.due ?? null}
              onChange={(v) => updateTask(task.id, { due: v ? dayjs(v).format('YYYY-MM-DD') : null })} />
            <Select size="xs" radius="md" label="Repeat" w={150} allowDeselect={false} data={REPEATS} value={task.repeat ?? 'none'}
              onChange={(v) => updateTask(task.id, { repeat: v })} />
            <Select size="xs" radius="md" label="Status" w={120} allowDeselect={false}
              data={STATUSES.map((s) => ({ value: s.value, label: s.label }))} value={task.status}
              onChange={(v) => (v === 'done' ? completeTask(task.id) : updateTask(task.id, { status: v, completedAt: null }))} />
            <Select size="xs" radius="md" label="Project" placeholder="None" clearable w={160}
              data={projects.map((p) => ({ value: p.id, label: p.name }))} value={task.projectId}
              onChange={(v) => updateTask(task.id, { projectId: v })} />
            <Stack gap={2}>
              <Text fz={12} fw={500}>Priority</Text>
              <Rating value={task.priority} onChange={(v) => updateTask(task.id, { priority: v })} count={5} size="sm" />
            </Stack>
          </Group>
          <Group gap="sm" align="flex-end">
            <TagsInput size="xs" radius="md" label="Tags" placeholder="home, calls…" w={260} data={allTags} value={task.tags ?? []}
              onChange={(v) => updateTask(task.id, { tags: v.map((x) => x.toLowerCase().replace(/^[@#]/, '').trim()).filter(Boolean) })} />
            <Select size="xs" radius="md" label="Time needed" placeholder="Not set" clearable w={140}
              data={[...ESTIMATES, ...(task.estimate && !ESTIMATES.some((e) => Number(e.value) === task.estimate) ? [{ value: String(task.estimate), label: fmtEstimate(task.estimate) }] : [])]}
              value={task.estimate ? String(task.estimate) : null} onChange={(v) => updateTask(task.id, { estimate: v ? Number(v) : null })} />
            <TextInput size="xs" radius="md" label="Waiting on" placeholder="Nobody" w={170} defaultValue={task.waitingOn ?? ''}
              onBlur={(e) => updateTask(task.id, { waitingOn: e.currentTarget.value.trim() || null })} />
          </Group>
          <Text fz={11.5} c="dimmed">
            {task.spentMinutes ? `${fmtEstimate(task.spentMinutes)} spent so far (from the timer). ` : ''}
            {task.repeat && task.repeat !== 'none' ? 'When you finish it, the next one appears automatically. ' : ''}
            Created {dayjs(task.created).format('MMM D')}{task.completedAt ? ` · finished ${dayjs(task.completedAt).format('MMM D')}` : ''}.
          </Text>
        </Stack>
      </Collapse>
    </Box>
  );
}
