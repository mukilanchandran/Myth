// Tasks: a list grouped by when things are due, or a board by status.
// Smart quick add ("pay rent friday #home !5 @bills ~30m every month"),
// search, filters (project, priority, tag, waiting on), sorting, select many
// at once, and one click to move everything overdue to today.
import { useMemo, useRef, useState } from 'react';
import {
  Stack, Group, Text, Badge, ActionIcon, TextInput, Select, Button, Menu, SegmentedControl, Box, Tooltip, Chip, Paper,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  IconPlus, IconTrash, IconSearch, IconList, IconLayoutKanban, IconChecks, IconLayoutDashboard, IconCalendarWeek, IconCalendarDue, IconX, IconFlag, IconFolder, IconInfoCircle, IconArrowForwardUp,
} from '@tabler/icons-react';
import dayjs from 'dayjs';
import { useStore } from '../../store/useStore';
import EmptyState from '../../shared/EmptyState';
import { readQuickAdd, fmtEstimate } from '../../ai/capture/taskQuickAdd';
import { GROUPS, SORTS, groupOf, sortTasks } from './taskViews';
import TaskRow from './TaskRow';
import TaskBoard from './TaskBoard';
import TaskDashboard from './TaskDashboard';
import TaskWeek from './TaskWeek';

const VIEWS = [
  { value: 'dashboard', label: 'Dashboard', icon: IconLayoutDashboard },
  { value: 'list', label: 'List', icon: IconList },
  { value: 'board', label: 'Board', icon: IconLayoutKanban },
  { value: 'week', label: 'Week', icon: IconCalendarWeek },
];

function QuickAddHint({ parsed }) {
  if (!parsed?.title) return null;
  const bits = [
    parsed.due && `due ${dayjs(parsed.due).format('ddd, MMM D')}`,
    parsed.projectName && `project ${parsed.projectName}${parsed.projectId ? '' : ' (new)'}`,
    parsed.priority && `priority ${parsed.priority}`,
    parsed.tags.length && parsed.tags.map((t) => `@${t}`).join(' '),
    parsed.estimate && `~${fmtEstimate(parsed.estimate)}`,
    parsed.repeat && `repeats ${parsed.repeat}`,
  ].filter(Boolean);
  return bits.length ? <Text fz={11.5} c="forest.7" fw={600} mt={4}>“{parsed.title}” · {bits.join(' · ')}</Text> : null;
}

function BulkBar({ ids, onDone }) {
  const { updateTasks, deleteTasks, projects } = useStore();
  const n = ids.length;
  const act = (fn, msg) => { fn(); notifications.show({ color: 'green', message: msg }); onDone(); };
  return (
    <Paper p="xs" radius="xl" withBorder style={{ position: 'sticky', top: 0, zIndex: 5, background: '#0D2D1C', borderColor: '#0D2D1C' }}>
      <Group gap="xs" justify="space-between">
        <Text c="white" fz={13} fw={700} pl={6}>{n} selected</Text>
        <Group gap={6}>
          <Button size="compact-sm" radius="xl" color="green" disabled={!n} leftSection={<IconChecks size={14} />} onClick={() => act(() => updateTasks(ids, { status: 'done' }), `${n} done`)}>Done</Button>
          <Menu radius="md">
            <Menu.Target><Button size="compact-sm" radius="xl" variant="white" color="dark" disabled={!n} leftSection={<IconCalendarDue size={14} />}>Due</Button></Menu.Target>
            <Menu.Dropdown>
              {[['Today', dayjs()], ['Tomorrow', dayjs().add(1, 'day')], ['Next Monday', dayjs().day(8)], ['In a week', dayjs().add(1, 'week')]].map(([l, d]) => (
                <Menu.Item key={l} onClick={() => act(() => updateTasks(ids, { due: d.format('YYYY-MM-DD') }), `${n} moved to ${l.toLowerCase()}`)}>{l}</Menu.Item>
              ))}
              <Menu.Item onClick={() => act(() => updateTasks(ids, { due: null }), 'Dates cleared')}>No date</Menu.Item>
            </Menu.Dropdown>
          </Menu>
          <Menu radius="md">
            <Menu.Target><Button size="compact-sm" radius="xl" variant="white" color="dark" disabled={!n} leftSection={<IconFlag size={14} />}>Priority</Button></Menu.Target>
            <Menu.Dropdown>{[5, 4, 3, 2, 1].map((p) => <Menu.Item key={p} onClick={() => act(() => updateTasks(ids, { priority: p }), `Priority ${p}`)}>Priority {p}</Menu.Item>)}</Menu.Dropdown>
          </Menu>
          {projects.length > 0 && (
            <Menu radius="md">
              <Menu.Target><Button size="compact-sm" radius="xl" variant="white" color="dark" disabled={!n} leftSection={<IconFolder size={14} />}>Project</Button></Menu.Target>
              <Menu.Dropdown>
                {projects.map((p) => <Menu.Item key={p.id} onClick={() => act(() => updateTasks(ids, { projectId: p.id }), `Moved to ${p.name}`)}>{p.name}</Menu.Item>)}
                <Menu.Item onClick={() => act(() => updateTasks(ids, { projectId: null }), 'Project removed')}>No project</Menu.Item>
              </Menu.Dropdown>
            </Menu>
          )}
          <Button size="compact-sm" radius="xl" color="red" disabled={!n} leftSection={<IconTrash size={14} />} onClick={() => window.confirm(`Delete ${n} task${n > 1 ? 's' : ''}?`) && act(() => deleteTasks(ids), `${n} deleted`)}>Delete</Button>
          <ActionIcon radius="xl" variant="subtle" color="gray" onClick={onDone} aria-label="Stop selecting"><IconX size={16} color="#fff" /></ActionIcon>
        </Group>
      </Group>
    </Paper>
  );
}

export default function TasksPanel() {
  const { tasks, addTask, addProject, deleteTasks, rescheduleOverdue, projects } = useStore();
  const [view, setViewRaw] = useState('dashboard');
  const setView = (v) => { setViewRaw(v); setSelecting(false); setSelected([]); };
  const [filter, setFilter] = useState('open');
  const [quick, setQuick] = useState('');
  const [search, setSearch] = useState('');
  const [project, setProject] = useState(null);
  const [minPriority, setMinPriority] = useState(null);
  const [tag, setTag] = useState(null);
  const [waiting, setWaiting] = useState(false);
  const [sort, setSort] = useState('smart');
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState([]);
  const [justAdded, setJustAdded] = useState(null);
  const quickRef = useRef(null);

  const parsed = quick.trim() ? readQuickAdd(quick, projects) : null;
  const quickAdd = () => {
    if (!parsed?.title) {
      quickRef.current?.focus();
      notifications.show({ color: 'gray', message: 'Type the task first — e.g. “call Ravi tomorrow”.' });
      return;
    }
    let projectId = parsed.projectId ?? project;
    let projectName = projects.find((p) => p.id === projectId)?.name ?? null;
    if (!projectId && parsed.projectName) {
      projectName = parsed.projectName.replace(/\b\w/g, (c) => c.toUpperCase());
      projectId = addProject({ name: projectName }).id;
    }
    addTask({
      title: parsed.title, due: parsed.due, projectId, priority: parsed.priority ?? 3,
      tags: parsed.tags, estimate: parsed.estimate, repeat: parsed.repeat ?? 'none',
    });
    const id = useStore.getState().tasks[0]?.id;
    setJustAdded(id);
    setQuick('');
    // in the list, make sure the new task is not hidden by the Done tab or a search
    if (filter === 'done') setFilter('open');
    if (search) setSearch('');
    const where = [parsed.due ? `due ${dayjs(parsed.due).format('ddd, MMM D')}` : 'no date', projectName].filter(Boolean).join(' · ');
    notifications.show({
      color: 'green', title: 'Task added',
      message: (
        <Group gap={8} justify="space-between" wrap="nowrap">
          <Text fz={13}>“{parsed.title}” · {where}</Text>
          {view !== 'list' && <Button size="compact-xs" radius="xl" variant="light" color="forest" onClick={() => { setFilter('open'); setView('list'); }}>Show in list</Button>}
        </Group>
      ),
    });
  };

  const allTags = useMemo(() => [...new Set(tasks.flatMap((t) => t.tags ?? []))].sort(), [tasks]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = tasks
      .filter((t) => view === 'board' || (filter === 'open' ? t.status !== 'done' : filter === 'done' ? t.status === 'done' : true))
      .filter((t) => !project || t.projectId === project)
      .filter((t) => !minPriority || t.priority >= Number(minPriority))
      .filter((t) => !tag || (t.tags ?? []).includes(tag))
      .filter((t) => !waiting || t.waitingOn)
      .filter((t) => !q || `${t.title} ${t.desc ?? ''} ${t.waitingOn ?? ''} ${(t.tags ?? []).join(' ')} ${(t.subtasks ?? []).map((s) => s.text).join(' ')}`.toLowerCase().includes(q));
    return sortTasks(rows, sort);
  }, [tasks, view, filter, project, minPriority, tag, waiting, search, sort]);

  const open = tasks.filter((t) => t.status !== 'done');
  const overdue = open.filter((t) => groupOf(t) === 'overdue').length;
  const doneToday = tasks.filter((t) => t.completedAt && dayjs(t.completedAt).isSame(dayjs(), 'day')).length;
  const doneWeek = tasks.filter((t) => t.completedAt && dayjs(t.completedAt).isAfter(dayjs().subtract(7, 'day'))).length;
  const todayMinutes = open.filter((t) => ['overdue', 'today'].includes(groupOf(t))).reduce((a, t) => a + (t.estimate ?? 0), 0);
  const waitingCount = open.filter((t) => t.waitingOn).length;
  const filtered = search || project || minPriority || tag || waiting;
  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const rowProps = (t) => ({ task: t, selecting, selected: selected.includes(t.id), onSelect: toggle });

  return (
    <Stack gap="md">
      <div>
        <Group gap="sm" wrap="nowrap">
          <TextInput
            ref={quickRef} style={{ flex: 1 }} radius="xl" placeholder="Quick add — “pay rent friday #home !5 @bills ~30m every month”"
            value={quick} onChange={(e) => setQuick(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && quickAdd()}
            rightSection={
              <Tooltip multiline w={260} label="Type naturally. Dates like “tomorrow” or “next friday” · #project · !1-!5 or !high for priority · @tag · ~30m for time needed · “every week” to repeat.">
                <IconInfoCircle size={16} color="#8a9691" />
              </Tooltip>
            }
          />
          <Button radius="xl" leftSection={<IconPlus size={16} />} onClick={quickAdd}>Add</Button>
        </Group>
        <QuickAddHint parsed={parsed} />
      </div>

      <Box style={{ overflowX: 'auto', alignSelf: 'stretch' }}>
        <SegmentedControl
          value={view} onChange={setView} radius="xl" size="sm" styles={{ root: { background: '#f1f4f2' } }}
          data={VIEWS.map((v) => ({ value: v.value, label: <Group gap={6} wrap="nowrap" px={4}><v.icon size={15} />{v.label}</Group> }))}
        />
      </Box>

      {view === 'dashboard' && <TaskDashboard onView={setView} justAdded={justAdded} />}
      {view === 'week' && <TaskWeek tasks={tasks} />}
      {(view === 'list' || view === 'board') && (<>

      <Group gap="xs">
        <Badge size="lg" variant="light" color="gray" radius="xl">{open.length} open</Badge>
        {overdue > 0 && (
          <Badge size="lg" variant="light" color="red" radius="xl" pr={4}
            rightSection={<Tooltip label="Move every overdue task to today"><ActionIcon size="sm" radius="xl" variant="filled" color="red" aria-label="Move overdue to today" onClick={() => { const n = rescheduleOverdue(); notifications.show({ color: 'green', message: `${n} task${n > 1 ? 's' : ''} moved to today` }); }}><IconArrowForwardUp size={12} /></ActionIcon></Tooltip>}>
            {overdue} overdue
          </Badge>
        )}
        <Badge size="lg" variant="light" color="green" radius="xl">{doneToday} done today · {doneWeek} this week</Badge>
        {todayMinutes > 0 && <Badge size="lg" variant="light" color="blue" radius="xl">~{fmtEstimate(todayMinutes)} planned today</Badge>}
        {waitingCount > 0 && <Badge size="lg" variant="light" color="yellow" radius="xl" style={{ cursor: 'pointer' }} onClick={() => setWaiting((w) => !w)}>{waitingCount} waiting on others</Badge>}
      </Group>

      <Group gap="xs" wrap="wrap">
        <TextInput size="xs" radius="xl" placeholder="Search tasks, notes, steps…" leftSection={<IconSearch size={13} />} value={search} onChange={(e) => setSearch(e.currentTarget.value)} style={{ flex: 1, minWidth: 160 }} />
        <Select size="xs" radius="xl" placeholder="All projects" clearable w={150} data={projects.map((p) => ({ value: p.id, label: p.name }))} value={project} onChange={setProject} />
        <Select size="xs" radius="xl" placeholder="Any priority" clearable w={130} data={[{ value: '4', label: 'Priority 4+' }, { value: '5', label: 'Priority 5' }]} value={minPriority} onChange={setMinPriority} />
        <Select size="xs" radius="xl" w={140} allowDeselect={false} data={SORTS} value={sort} onChange={setSort} aria-label="Sort" />
        {view === 'list' && (
          <Button size="xs" radius="xl" variant={selecting ? 'filled' : 'light'} color="forest" leftSection={<IconChecks size={13} />}
            onClick={() => { setSelecting((s) => !s); setSelected([]); }}>Select</Button>
        )}
      </Group>

      {(allTags.length > 0 || waiting) && (
        <Group gap={6}>
          {allTags.map((t) => <Chip key={t} size="xs" radius="xl" color="forest" checked={tag === t} onChange={() => setTag(tag === t ? null : t)}>@{t}</Chip>)}
          <Chip size="xs" radius="xl" color="yellow" checked={waiting} onChange={() => setWaiting((w) => !w)}>Waiting on others</Chip>
        </Group>
      )}

      {selecting && <BulkBar ids={selected} onDone={() => { setSelecting(false); setSelected([]); }} />}

      {view === 'board' ? (
        <TaskBoard tasks={shown} />
      ) : (
        <>
          <SegmentedControl
            value={filter} onChange={setFilter} radius="xl" size="sm" fullWidth styles={{ root: { background: '#f1f4f2' } }}
            data={[
              { value: 'open', label: `Open (${open.length})` },
              { value: 'done', label: `Done (${tasks.length - open.length})` },
              { value: 'all', label: 'All' },
            ]}
          />
          {selecting && shown.length > 0 && (
            <Group gap={6}>
              <Button size="compact-xs" variant="subtle" radius="xl" onClick={() => setSelected(shown.map((t) => t.id))}>Select all {shown.length}</Button>
              {selected.length > 0 && <Button size="compact-xs" variant="subtle" color="gray" radius="xl" onClick={() => setSelected([])}>Clear</Button>}
            </Group>
          )}

          {shown.length === 0 && <EmptyState kind="tasks" title={filtered ? 'No tasks match' : filter === 'done' ? 'Nothing finished yet' : 'No tasks here'} hint={filtered ? 'Try another search or clear the filters.' : filter === 'done' ? 'Completed tasks land here — tick one off and watch it move.' : 'Type one above, or just tell Myth AI “remind me to…”, “add a task…”.'} />}

          {filter === 'open' && sort === 'smart' ? (
            GROUPS.map((g) => {
              const rows = shown.filter((t) => groupOf(t) === g.key);
              if (!rows.length) return null;
              const mins = rows.reduce((a, t) => a + (t.estimate ?? 0), 0);
              return (
                <Stack key={g.key} gap={8}>
                  <Group gap={8}>
                    <Text fz={12} fw={800} tt="uppercase" lts={0.6} c={g.color}>{g.label}</Text>
                    <Text fz={12} fw={700} c="dimmed">{rows.length}{mins ? ` · ~${fmtEstimate(mins)}` : ''}</Text>
                  </Group>
                  {rows.map((t) => <TaskRow key={t.id} {...rowProps(t)} />)}
                </Stack>
              );
            })
          ) : (
            <Stack gap={8}>
              {filter === 'done' && shown.length > 0 && !selecting && (
                <Group justify="flex-end">
                  <Button size="compact-xs" variant="subtle" color="red" radius="xl" leftSection={<IconTrash size={12} />}
                    onClick={() => window.confirm(`Delete ${shown.length} finished task${shown.length > 1 ? 's' : ''}?`) && deleteTasks(shown.map((t) => t.id))}>Clear finished</Button>
                </Group>
              )}
              {shown.map((t) => <TaskRow key={t.id} {...rowProps(t)} />)}
            </Stack>
          )}
        </>
      )}
      </>)}
      <Box h={4} />
    </Stack>
  );
}
