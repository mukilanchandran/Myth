// Calendar: the month grid with events, repeating events, tasks due and
// reminders; pick a day to see its agenda; click anything on the calendar to
// edit, move, repeat or delete it.
import { useState } from 'react';
import { useMediaQuery } from '@mantine/hooks';
import { Stack, Group, Text, ActionIcon, Box, Badge, Button, TextInput, Select, Modal, Textarea, SegmentedControl } from '@mantine/core';
import { DateInput, TimeInput } from '@mantine/dates';
import { IconChevronLeft, IconChevronRight, IconPlus, IconTrash, IconRepeat, IconMapPin } from '@tabler/icons-react';
import dayjs from 'dayjs';
import { useStore } from '../../store/useStore';
import { useUI } from '../../store/useUI';
import { eventIcon } from '../../shared/icons';
import { occursOn, nextOccurrence, EVENT_REPEATS } from '../../ai/day/occurrences';

const KINDS = [
  { value: 'event', label: 'Event' }, { value: 'meeting', label: 'Meeting' },
  { value: 'birthday', label: 'Birthday' }, { value: 'bill', label: 'Bill / renewal' },
];
const BLANK = { id: null, title: '', date: dayjs().format('YYYY-MM-DD'), time: '', end: '', kind: 'event', repeat: 'none', location: '', notes: '' };
const repeatOf = (e) => (e.yearly ? 'yearly' : e.repeat ?? 'none');

function EventForm({ initial, onClose }) {
  const { addEvent, updateEvent, deleteEvent, addTask } = useStore();
  const [form, setForm] = useState(initial);
  const isNew = !initial.id;
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const save = () => {
    if (!form.title.trim()) return;
    const date = dayjs(form.date).format('YYYY-MM-DD');
    if (form.kind === 'task') { addTask({ title: form.title.trim(), due: date }); onClose(); return; }
    const repeat = form.kind === 'birthday' ? 'yearly' : form.repeat;
    const data = {
      title: form.title.trim(), date, time: form.time || null, end: form.end || null, kind: form.kind,
      repeat, yearly: repeat === 'yearly', location: form.location.trim() || null, notes: form.notes.trim(),
    };
    if (isNew) addEvent(data); else updateEvent(form.id, data);
    onClose();
  };
  return (
    <Stack gap="sm">
      <TextInput radius="md" label="Title" placeholder="What's happening?" data-autofocus value={form.title} onChange={(e) => set({ title: e.currentTarget.value })} onKeyDown={(e) => e.key === 'Enter' && save()} />
      <Select radius="md" label="Type" allowDeselect={false} value={form.kind} onChange={(v) => set({ kind: v })} data={isNew ? [{ value: 'task', label: 'Task (due this day)' }, ...KINDS] : KINDS} />
      <Group grow>
        <DateInput radius="md" label="Date" value={form.date} onChange={(v) => v && set({ date: dayjs(v).format('YYYY-MM-DD') })} />
        {form.kind !== 'task' && <TimeInput radius="md" label="Starts" value={form.time ?? ''} onChange={(e) => set({ time: e.currentTarget.value })} />}
        {form.kind !== 'task' && <TimeInput radius="md" label="Ends" value={form.end ?? ''} onChange={(e) => set({ end: e.currentTarget.value })} />}
      </Group>
      {form.kind !== 'task' && (
        <>
          {form.kind !== 'birthday' && <Select radius="md" label="Repeat" allowDeselect={false} value={form.repeat} onChange={(v) => set({ repeat: v })} data={Object.entries(EVENT_REPEATS).map(([value, label]) => ({ value, label }))} />}
          <TextInput radius="md" label="Location" placeholder="Optional" value={form.location ?? ''} onChange={(e) => set({ location: e.currentTarget.value })} />
          <Textarea radius="md" label="Notes" placeholder="Agenda, who's coming, what to bring…" autosize minRows={2} value={form.notes ?? ''} onChange={(e) => set({ notes: e.currentTarget.value })} />
        </>
      )}
      <Group justify={isNew ? 'flex-end' : 'space-between'}>
        {!isNew && <Button variant="subtle" color="red" radius="xl" leftSection={<IconTrash size={14} />} onClick={() => { deleteEvent(form.id); onClose(); }}>Delete{repeatOf(initial) !== 'none' ? ' all' : ''}</Button>}
        <Button radius="xl" color="forest" onClick={save}>Save</Button>
      </Group>
    </Stack>
  );
}

function AgendaItem({ it, onOpen }) {
  const meta = eventIcon(it._kind);
  const EIcon = meta.icon;
  return (
    <Group gap={8} className="glass" p={8} style={{ borderRadius: 12, cursor: 'pointer' }} wrap="nowrap" onClick={() => onOpen(it)}>
      <Text fz={12} fw={700} c="dimmed" w={78} style={{ flexShrink: 0 }}>{it.time ? `${it.time}${it.end ? `–${it.end}` : ''}` : it._type === 'task' ? 'due' : 'all day'}</Text>
      <EIcon size={15} color={meta.color} style={{ flexShrink: 0 }} />
      <Box style={{ flex: 1, minWidth: 0 }}>
        <Text fz={13} fw={600} truncate>{it.title}</Text>
        {(it.location || repeatOf(it) !== 'none') && (
          <Group gap={8}>
            {it.location && <Group gap={2}><IconMapPin size={11} color="#8a9691" /><Text fz={11} c="dimmed">{it.location}</Text></Group>}
            {it._type === 'event' && repeatOf(it) !== 'none' && <Group gap={2}><IconRepeat size={11} color="#8a9691" /><Text fz={11} c="dimmed">{EVENT_REPEATS[repeatOf(it)]}</Text></Group>}
          </Group>
        )}
      </Box>
      <Badge size="xs" variant="light" color="gray">{it._type === 'event' ? it.kind : it._type}</Badge>
    </Group>
  );
}


export default function CalendarPanel() {
  const { events, tasks, reminders = [] } = useStore();
  const setPanel = useUI((s) => s.setPanel);
  const [month, setMonth] = useState(dayjs().startOf('month'));
  const [selected, setSelected] = useState(dayjs().format('YYYY-MM-DD'));
  const [view, setView] = useState('day');
  const [editing, setEditing] = useState(null); // form values, or null
  // narrow screens: day cells show coloured dots instead of titles
  const compact = useMediaQuery('(max-width: 600px)');

  const itemsOn = (d) => {
    const key = d.format('YYYY-MM-DD');
    const evs = events.filter((e) => occursOn(e, d)).map((e) => ({ ...e, _kind: e.kind, _type: 'event' }))
      .sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'));
    const due = tasks.filter((t) => t.status !== 'done' && t.due === key).map((t) => ({ id: t.id, title: t.title, _kind: 'task', _type: 'task' }));
    const rem = reminders.filter((r) => !r.done && r.date === key).map((r) => ({ id: r.id, title: r.title, time: r.time, _kind: 'reminder', _type: 'reminder' }));
    return [...evs, ...rem, ...due];
  };

  const open = (it) => {
    if (it._type === 'task') return setPanel('tasks');
    if (it._type === 'reminder') return setPanel('reminders');
    const e = events.find((x) => x.id === it.id);
    if (e) setEditing({ ...BLANK, ...e, repeat: repeatOf(e), time: e.time ?? '', end: e.end ?? '', location: e.location ?? '', notes: e.notes ?? '' });
  };

  const start = month.startOf('week');
  const cells = Array.from({ length: 42 }, (_, i) => start.add(i, 'day'));
  const day = dayjs(selected);
  const agenda = view === 'day'
    ? [{ d: day, items: itemsOn(day) }]
    : Array.from({ length: 7 }, (_, i) => day.add(i, 'day')).map((d) => ({ d, items: itemsOn(d) })).filter((x) => x.items.length);
  const upcomingRepeats = events.filter((e) => repeatOf(e) !== 'none' && e.kind !== 'birthday');

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Group gap={6}>
          <ActionIcon variant="subtle" radius="xl" onClick={() => setMonth(month.subtract(1, 'month'))} aria-label="Previous month"><IconChevronLeft size={18} /></ActionIcon>
          <Text fw={800} fz={17} w={150} ta="center">{month.format('MMMM YYYY')}</Text>
          <ActionIcon variant="subtle" radius="xl" onClick={() => setMonth(month.add(1, 'month'))} aria-label="Next month"><IconChevronRight size={18} /></ActionIcon>
        </Group>
        <Group gap={6}>
          <Button size="xs" radius="xl" variant="subtle" onClick={() => { setMonth(dayjs().startOf('month')); setSelected(dayjs().format('YYYY-MM-DD')); }}>Today</Button>
          <Button size="xs" radius="xl" leftSection={<IconPlus size={14} />} onClick={() => setEditing({ ...BLANK, date: selected })}>Add</Button>
        </Group>
      </Group>

      <Box>
        <Group gap={0} mb={4}>
          {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
            <Text key={d} fz={11} fw={700} c="dimmed" ta="center" style={{ width: `${100 / 7}%` }}>{d}</Text>
          ))}
        </Group>
        <Box style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 4 }}>
          {cells.map((d) => {
            const key = d.format('YYYY-MM-DD');
            const items = itemsOn(d);
            const inMonth = d.isSame(month, 'month');
            const isToday = d.isSame(dayjs(), 'day');
            const isSel = key === selected;
            return (
              <Box
                key={key}
                p={compact ? 2 : 4}
                onClick={() => setSelected(key)}
                onDoubleClick={() => setEditing({ ...BLANK, date: key })}
                title="Click to see the day · double-click to add"
                style={{
                  minHeight: compact ? 44 : 64, borderRadius: 10, cursor: 'pointer', minWidth: 0,
                  background: isSel ? 'rgba(13,45,28,0.16)' : isToday ? 'rgba(13,45,28,0.08)' : 'rgba(255,255,255,0.45)',
                  border: isSel ? '1.5px solid #0D2D1C' : isToday ? '1.5px dashed #1b5a38' : '1px solid rgba(20,60,40,0.08)',
                  opacity: inMonth ? 1 : 0.4,
                }}
              >
                <Text fz={11.5} fw={isToday ? 800 : 600} ta="right" pr={2}>{d.date()}</Text>
                {compact ? (
                  <Group gap={3} px={3} pt={2} wrap="wrap">
                    {items.slice(0, 4).map((it) => <Box key={`${it._type}${it.id}`} w={6} h={6} style={{ borderRadius: 3, background: eventIcon(it._kind).color }} />)}
                  </Group>
                ) : (
                  <Stack gap={2}>
                    {items.slice(0, 2).map((it) => {
                      const meta = eventIcon(it._kind);
                      return (
                        <Text key={`${it._type}${it.id}`} fz={9.5} lineClamp={1} px={4} py={1}
                          onClick={(e) => { e.stopPropagation(); setSelected(key); open(it); }}
                          style={{ background: `${meta.color}22`, borderRadius: 5, color: meta.color, fontWeight: 700 }}>
                          {it.title}
                        </Text>
                      );
                    })}
                    {items.length > 2 && <Text fz={9} c="dimmed" px={4}>+{items.length - 2} more</Text>}
                  </Stack>
                )}
              </Box>
            );
          })}
        </Box>
      </Box>

      <Group justify="space-between">
        <Text fw={700} fz={14}>{view === 'day' ? (day.isSame(dayjs(), 'day') ? 'Today' : day.format('dddd, MMM D')) : `7 days from ${day.format('MMM D')}`}</Text>
        <SegmentedControl size="xs" radius="xl" value={view} onChange={setView} data={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Next 7 days' }]} />
      </Group>
      <Stack gap={6}>
        {agenda.every((x) => !x.items.length) && (
          <Group gap={8} className="glass" p="sm" style={{ borderRadius: 12 }}>
            <Text fz={13} c="dimmed" style={{ flex: 1 }}>Nothing planned{view === 'day' ? ' this day' : ' this week'}.</Text>
            <Button size="compact-xs" radius="xl" variant="light" color="forest" onClick={() => setEditing({ ...BLANK, date: selected })}>Add something</Button>
          </Group>
        )}
        {agenda.map(({ d, items }) => (
          <Stack key={d.format('YYYY-MM-DD')} gap={6}>
            {view === 'week' && <Text fz={12} fw={800} c="dimmed" tt="uppercase" lts={0.5} mt={4}>{d.format('ddd, MMM D')}</Text>}
            {items.map((it) => <AgendaItem key={`${it._type}${it.id}`} it={it} onOpen={open} />)}
          </Stack>
        ))}
      </Stack>

      {upcomingRepeats.length > 0 && (
        <Stack gap={6}>
          <Text fw={700} fz={14}>Repeating</Text>
          {upcomingRepeats.map((e) => {
            const next = nextOccurrence(e);
            return (
              <Group key={e.id} gap={8} px={4} wrap="nowrap" style={{ cursor: 'pointer' }} onClick={() => open({ ...e, _type: 'event' })}>
                <IconRepeat size={14} color="#8a9691" />
                <Text fz={13} style={{ flex: 1 }} truncate>{e.title}</Text>
                <Text fz={12} c="dimmed">{EVENT_REPEATS[repeatOf(e)]}{next ? ` · next ${next.format('ddd, MMM D')}` : ''}</Text>
              </Group>
            );
          })}
        </Stack>
      )}

      <Modal opened={!!editing} onClose={() => setEditing(null)} radius="xl"
        title={<Text fw={700}>{editing?.id ? 'Edit' : `Add on ${dayjs(editing?.date).format('ddd, MMM D')}`}</Text>}>
        {editing && <EventForm key={editing.id ?? editing.date} initial={editing} onClose={() => setEditing(null)} />}
      </Modal>
    </Stack>
  );
}
