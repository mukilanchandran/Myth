// Board view: one column per status. Drag a card to another column to move
// it (or use its menu); dropping on Done completes it.
import { useState } from 'react';
import { Group, Text, Box, Checkbox, Stack } from '@mantine/core';
import { useStore } from '../../store/useStore';
import { STATUSES } from './taskViews';
import { TaskBadges, TaskMenu } from './TaskRow';

export default function TaskBoard({ tasks }) {
  const { updateTask, completeTask, projects } = useStore();
  const [over, setOver] = useState(null);

  const move = (id, status) => {
    const t = tasks.find((x) => x.id === id);
    if (!t || t.status === status) return;
    if (status === 'done') completeTask(id);
    else updateTask(id, { status, completedAt: null });
  };

  return (
    <Box style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(190px, 1fr))', gap: 10, overflowX: 'auto', paddingBottom: 6 }}>
      {STATUSES.map((col) => {
        const cards = tasks.filter((t) => t.status === col.value);
        return (
          <Box
            key={col.value}
            onDragOver={(e) => { e.preventDefault(); setOver(col.value); }}
            onDragLeave={() => setOver((o) => (o === col.value ? null : o))}
            onDrop={(e) => { e.preventDefault(); move(e.dataTransfer.getData('text/task'), col.value); setOver(null); }}
            data-column={col.value}
            p="sm"
            style={{ background: over === col.value ? 'rgba(13,45,28,0.08)' : '#f7faf8', borderRadius: 16, border: over === col.value ? '1.5px dashed #1b5a38' : '1px solid #e9eeeb', minHeight: 220 }}
          >
            <Group justify="space-between" mb={8}>
              <Text fz={11.5} fw={800} tt="uppercase" lts={0.6} c={`${col.color}.7`}>{col.label}</Text>
              <Text fz={11.5} fw={700} c="dimmed">{cards.length}</Text>
            </Group>
            <Stack gap={6}>
              {cards.length === 0 && <Text fz={12} c="dimmed" ta="center" py="md">Drop here</Text>}
              {cards.map((t) => (
                <Box
                  key={t.id}
                  draggable
                  onDragStart={(e) => { e.dataTransfer.setData('text/task', t.id); e.dataTransfer.effectAllowed = 'move'; }}
                  data-task={t.title}
                  p={10}
                  style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5ebe7', cursor: 'grab' }}
                >
                  <Group gap={8} wrap="nowrap" align="flex-start">
                    <Checkbox size="xs" radius="xl" color="forest" mt={2} checked={t.status === 'done'} aria-label={`Complete ${t.title}`}
                      onChange={() => (t.status === 'done' ? updateTask(t.id, { status: 'todo', completedAt: null }) : completeTask(t.id))} />
                    <Text fz={13} fw={600} lh={1.35} style={{ flex: 1 }} td={t.status === 'done' ? 'line-through' : undefined}>{t.title}</Text>
                    <TaskMenu task={t} />
                  </Group>
                  <TaskBadges task={t} projects={projects} compact />
                </Box>
              ))}
            </Stack>
          </Box>
        );
      })}
    </Box>
  );
}
