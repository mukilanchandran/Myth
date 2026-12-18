// Shared bits of the Tasks screen: statuses, repeats, grouping and sorting.
import dayjs from 'dayjs';

export const STATUSES = [
  { value: 'todo', label: 'To do', color: 'gray' },
  { value: 'doing', label: 'Doing', color: 'blue' },
  { value: 'review', label: 'Review', color: 'violet' },
  { value: 'blocked', label: 'Blocked', color: 'red' },
  { value: 'done', label: 'Done', color: 'green' },
];

export const REPEATS = [
  { value: 'none', label: 'Does not repeat' },
  { value: 'daily', label: 'Every day' },
  { value: 'weekdays', label: 'Every weekday' },
  { value: 'weekly', label: 'Every week' },
  { value: 'monthly', label: 'Every month' },
  { value: 'yearly', label: 'Every year' },
];

export const ESTIMATES = [
  { value: '15', label: '15 min' }, { value: '30', label: '30 min' }, { value: '45', label: '45 min' },
  { value: '60', label: '1 hour' }, { value: '90', label: '1.5 hours' }, { value: '120', label: '2 hours' },
  { value: '180', label: '3 hours' }, { value: '240', label: 'Half a day' }, { value: '480', label: 'A full day' },
];

export const GROUPS = [
  { key: 'overdue', label: 'Overdue', color: '#c92a2a' },
  { key: 'today', label: 'Today', color: '#0D2D1C' },
  { key: 'week', label: 'Next 7 days', color: '#1971c2' },
  { key: 'later', label: 'Later', color: '#6f7f76' },
  { key: 'none', label: 'No date', color: '#6f7f76' },
];

export function groupOf(t, now = dayjs()) {
  if (!t.due) return 'none';
  const d = dayjs(t.due);
  if (d.isBefore(now, 'day')) return 'overdue';
  if (d.isSame(now, 'day')) return 'today';
  if (d.isBefore(now.add(8, 'day'), 'day')) return 'week';
  return 'later';
}

export const SORTS = [
  { value: 'smart', label: 'By due date' },
  { value: 'priority', label: 'By priority' },
  { value: 'newest', label: 'Newest first' },
  { value: 'title', label: 'A → Z' },
];

export function sortTasks(list, how) {
  const byDue = (a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999');
  const rows = [...list];
  if (how === 'priority') return rows.sort((a, b) => b.priority - a.priority || byDue(a, b));
  if (how === 'newest') return rows.sort((a, b) => (b.created ?? '').localeCompare(a.created ?? ''));
  if (how === 'title') return rows.sort((a, b) => a.title.localeCompare(b.title));
  return rows.sort((a, b) => byDue(a, b) || b.priority - a.priority);
}
