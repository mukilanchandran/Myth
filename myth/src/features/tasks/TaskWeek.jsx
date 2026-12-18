// The week at a glance: Monday to Sunday with the tasks due each day and the
// calendar's meetings and events beside them. Drag a task to another day to
// move its due date; tick it to finish it.
import { useState } from 'react';
import { Group, Text, Box, ActionIcon, Checkbox, Tooltip, Stack } from '@mantine/core';
import { IconChevronLeft, IconChevronRight, IconCalendarEvent } from '@tabler/icons-react';
import dayjs from 'dayjs';
import { useStore } from '../../store/useStore';
import { occursOn } from '../../ai/day/occurrences';
import { weekOf } from '../../ai/insights/taskStats';

export default function TaskWeek({ tasks, compact = false }) {
  const { events = [], updateTask, completeTask } = useStore();
  const [ref, setRef] = useState(dayjs());
  const [over, setOver] = useState(null);
  const days = weekOf(ref);

  return (
    <Box className="glass" p="md" style={{ borderRadius: 20 }}>
      <Group justify="space-between" mb="sm">
        <Text fw={800} fz={15}>{days[0].format('MMM D')} – {days[6].format(days[0].month() === days[6].month() ? 'D' : 'MMM D')}</Text>
        <Group gap={4}>
          <ActionIcon size="sm" radius="xl" variant="light" color="gray" onClick={() => setRef(ref.subtract(1, 'week'))} aria-label="Previous week"><IconChevronLeft size={14} /></ActionIcon>
          <Text fz={12} fw={700} c="dimmed" style={{ cursor: 'pointer' }} onClick={() => setRef(dayjs())}>This week</Text>
          <ActionIcon size="sm" radius="xl" variant="light" color="gray" onClick={() => setRef(ref.add(1, 'week'))} aria-label="Next week"><IconChevronRight size={14} /></ActionIcon>
        </Group>
      </Group>
      <Box style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6 }}>
        {days.map((d) => {
          const k = d.format('YYYY-MM-DD');
          const today = d.isSame(dayjs(), 'day');
          const past = d.isBefore(dayjs(), 'day');
          const due = tasks.filter((t) => t.due === k);
          const evs = events.filter((e) => occursOn(e, d)).sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'));
          return (
            <Box
              key={k}
              data-day={k}
              onDragOver={(e) => { e.preventDefault(); setOver(k); }}
              onDragLeave={() => setOver((o) => (o === k ? null : o))}
              onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/task'); if (id) updateTask(id, { due: k }); setOver(null); }}
              p={6}
              style={{ minHeight: compact ? 150 : 260, borderRadius: 14, background: over === k ? 'rgba(13,45,28,0.08)' : today ? 'rgba(13,45,28,0.04)' : 'transparent', border: over === k ? '1.5px dashed #1b5a38' : '1px solid transparent' }}
            >
              <Stack gap={0} align="center" mb={8}>
                <Text fz={11} fw={600} c="dimmed">{d.format('ddd')}</Text>
                <Box px={8} py={1} style={{ borderRadius: 999, background: today ? '#0D2D1C' : 'transparent' }}>
                  <Text fz={15} fw={800} c={today ? 'white' : past ? 'dimmed' : undefined}>{d.format('D')}</Text>
                </Box>
              </Stack>
              <Stack gap={5}>
                {evs.slice(0, compact ? 2 : 6).map((e) => (
                  <Tooltip key={e.id} label={`${e.title}${e.time ? ` · ${e.time}` : ''}`} openDelay={200}>
                    <Group gap={4} wrap="nowrap" px={6} py={4} style={{ borderRadius: 8, background: 'rgba(112,72,232,0.08)' }}>
                      <IconCalendarEvent size={11} color="#7048e8" style={{ flexShrink: 0 }} />
                      <Text fz={10.5} fw={600} c="#5f3dc4" truncate>{e.time ? `${e.time} ` : ''}{e.title}</Text>
                    </Group>
                  </Tooltip>
                ))}
                {due.map((t) => {
                  const done = t.status === 'done';
                  const late = !done && past;
                  return (
                    <Box
                      key={t.id}
                      draggable={!done}
                      onDragStart={(e) => { e.dataTransfer.setData('text/task', t.id); e.dataTransfer.effectAllowed = 'move'; }}
                      data-week-task={t.title}
                      px={6} py={5}
                      style={{
                        borderRadius: 10, cursor: done ? 'default' : 'grab',
                        background: done ? 'rgba(13,45,28,0.05)' : today ? 'linear-gradient(135deg,#0D2D1C,#1b5a38)' : '#fff',
                        border: late ? '1px solid rgba(224,49,49,0.45)' : '1px solid #e5ebe7',
                        boxShadow: today && !done ? '0 4px 12px rgba(13,45,28,0.25)' : undefined,
                      }}
                    >
                      <Group gap={5} wrap="nowrap" align="flex-start">
                        <Checkbox size="xs" radius="xl" color="forest" checked={done} aria-label={`Complete ${t.title}`}
                          onChange={() => (done ? updateTask(t.id, { status: 'todo', completedAt: null }) : completeTask(t.id))}
                          styles={{ input: today && !done ? { background: 'transparent', borderColor: 'rgba(255,255,255,0.7)' } : undefined }} />
                        <Text fz={11} fw={600} lh={1.3} lineClamp={2} td={done ? 'line-through' : undefined} c={done ? 'dimmed' : today ? 'white' : late ? 'red.8' : undefined}>{t.title}</Text>
                      </Group>
                    </Box>
                  );
                })}
                {!due.length && !evs.length && !compact && <Text fz={10.5} c="dimmed" ta="center" mt="md">—</Text>}
              </Stack>
            </Box>
          );
        })}
      </Box>
      {!compact && <Text fz={11.5} c="dimmed" mt="xs">Drag a task to another day to move its due date. Meetings and events come from the Calendar.</Text>}
    </Box>
  );
}
