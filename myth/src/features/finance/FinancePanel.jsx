// Finance: month by month — income, spending and net against last month,
// spending by category, monthly budgets that warn before you overspend, and
// every entry searchable, editable and exportable as CSV.
import { useMemo, useState } from 'react';
import {
  Stack, Group, Text, ActionIcon, TextInput, Box, NumberInput, Select,
  SegmentedControl, Badge, Button, Modal, Progress, Tooltip,
} from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { IconPlus, IconTrash, IconTrendingUp, IconTrendingDown, IconPigMoney, IconChevronLeft, IconChevronRight, IconSearch, IconDownload, IconTarget, IconPencil } from '@tabler/icons-react';
import { DonutChart } from '@mantine/charts';
import dayjs from 'dayjs';
import { useStore } from '../../store/useStore';
import EmptyState from '../../shared/EmptyState';

const CATEGORIES = ['Food', 'Groceries', 'Transport', 'Home & Bills', 'Entertainment', 'Health', 'Shopping', 'Learning', 'Salary', 'Other'];
const COLORS = ['#0D2D1C', '#1971c2', '#e8590c', '#7048e8', '#f08c00', '#e03131', '#0ca678', '#845ef7', '#3bc9db', '#868e96'];
const rupees = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;

function totals(transactions, month) {
  const rows = transactions.filter((t) => dayjs(t.date).isSame(month, 'month'));
  const spent = rows.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
  const earned = rows.filter((t) => t.type === 'income').reduce((a, t) => a + t.amount, 0);
  const byCat = {};
  rows.filter((t) => t.type === 'expense').forEach((t) => { byCat[t.category] = (byCat[t.category] ?? 0) + t.amount; });
  return { rows, spent, earned, byCat };
}

function exportCsv(rows, month) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = ['Date,Type,Category,Note,Amount', ...rows.map((t) => [t.date, t.type, t.category, t.note, t.amount].map(esc).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `myth-finance-${month.format('YYYY-MM')}.csv` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function EditEntry({ entry, onClose }) {
  const { updateTransaction, deleteTransaction } = useStore();
  const [form, setForm] = useState(entry);
  if (!entry) return null;
  const save = () => {
    if (!(Number(form.amount) > 0)) return;
    updateTransaction(entry.id, { type: form.type, amount: Number(form.amount), category: form.category, note: form.note.trim(), date: dayjs(form.date).format('YYYY-MM-DD') });
    onClose();
  };
  return (
    <Stack gap="sm">
      <SegmentedControl value={form.type} onChange={(v) => setForm({ ...form, type: v })} radius="xl" size="xs" fullWidth data={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]} />
      <Group grow>
        <NumberInput radius="md" label="Amount ₹" hideControls value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} data-autofocus />
        <DateInput radius="md" label="Date" value={form.date} onChange={(v) => v && setForm({ ...form, date: dayjs(v).format('YYYY-MM-DD') })} />
      </Group>
      <Select radius="md" label="Category" data={[...new Set([...CATEGORIES, form.category])]} value={form.category} onChange={(v) => v && setForm({ ...form, category: v })} searchable />
      <TextInput radius="md" label="Note" value={form.note} onChange={(e) => setForm({ ...form, note: e.currentTarget.value })} />
      <Group justify="space-between">
        <Button variant="subtle" color="red" radius="xl" leftSection={<IconTrash size={14} />} onClick={() => { deleteTransaction(entry.id); onClose(); }}>Delete</Button>
        <Button color="forest" radius="xl" onClick={save}>Save</Button>
      </Group>
    </Stack>
  );
}

function Budgets({ byCat, spent }) {
  const { budgets = {}, setBudget } = useStore();
  const [cat, setCat] = useState('Total');
  const [amount, setAmount] = useState('');
  const rows = Object.entries(budgets).sort(([a], [b]) => (a === 'Total' ? -1 : b === 'Total' ? 1 : a.localeCompare(b)));
  const dayShare = dayjs().date() / dayjs().daysInMonth();
  return (
    <Box className="glass" p="md" style={{ borderRadius: 16 }}>
      <Group gap={6} mb="xs"><IconTarget size={16} color="#0D2D1C" /><Text fw={700} fz={14}>Monthly budgets</Text></Group>
      {rows.length === 0 && <Text fz={12.5} c="dimmed" mb="xs">Set a limit for the month or for one category — Myth warns you before you go over. Or tell Myth AI “set a food budget of 6000”.</Text>}
      <Stack gap={10} mb="sm">
        {rows.map(([c, limit]) => {
          const used = c === 'Total' ? spent : byCat[c] ?? 0;
          const pct = Math.round((used / limit) * 100);
          const color = pct >= 100 ? 'red' : pct >= dayShare * 100 + 10 ? 'orange' : 'forest';
          return (
            <div key={c}>
              <Group justify="space-between" mb={3}>
                <Text fz={13} fw={600}>{c === 'Total' ? 'Whole month' : c}</Text>
                <Group gap={6}>
                  <Text fz={12.5} c={pct >= 100 ? 'red' : 'dimmed'} fw={600}>{rupees(used)} of {rupees(limit)}{pct >= 100 ? ` · over by ${rupees(used - limit)}` : ` · ${rupees(limit - used)} left`}</Text>
                  <ActionIcon size="xs" variant="subtle" color="gray" onClick={() => setBudget(c, 0)} aria-label={`Remove ${c} budget`}><IconTrash size={11} /></ActionIcon>
                </Group>
              </Group>
              <Progress value={Math.min(100, pct)} color={color} radius="xl" size="sm" />
            </div>
          );
        })}
      </Stack>
      <Group gap="xs">
        <Select size="xs" radius="xl" w={150} data={['Total', ...CATEGORIES.filter((c) => c !== 'Salary')]} value={cat} onChange={(v) => v && setCat(v)} />
        <NumberInput size="xs" radius="xl" w={120} placeholder="Limit ₹" hideControls value={amount} onChange={setAmount} onKeyDown={(e) => { if (e.key === 'Enter' && Number(amount) > 0) { setBudget(cat, Number(amount)); setAmount(''); } }} />
        <Button size="xs" radius="xl" variant="light" color="forest" disabled={!(Number(amount) > 0)} onClick={() => { setBudget(cat, Number(amount)); setAmount(''); }}>Set</Button>
      </Group>
    </Box>
  );
}

export default function FinancePanel() {
  const { transactions, addTransaction } = useStore();
  const [month, setMonth] = useState(dayjs().startOf('month'));
  const [type, setType] = useState('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [search, setSearch] = useState('');
  const [show, setShow] = useState('all');
  const [editing, setEditing] = useState(null);

  const cur = useMemo(() => totals(transactions, month), [transactions, month]);
  const prev = useMemo(() => totals(transactions, month.subtract(1, 'month')), [transactions, month]);
  const isThisMonth = month.isSame(dayjs(), 'month');
  // budgets are always about the month you are in
  const thisMonth = useMemo(() => totals(transactions, dayjs()), [transactions]);
  const donut = Object.entries(cur.byCat).sort((a, b) => b[1] - a[1]).map(([name, value], i) => ({ name, value, color: COLORS[i % COLORS.length] }));

  const list = cur.rows
    .filter((t) => show === 'all' || t.type === show)
    .filter((t) => !search.trim() || `${t.note} ${t.category} ${t.amount}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date));

  const add = () => {
    if (!(Number(amount) > 0)) return;
    addTransaction({ type, amount: Number(amount), category: type === 'income' && category === 'Food' ? 'Salary' : category, note: note.trim(), date });
    setAmount(''); setNote('');
  };

  const change = (now, before) => {
    if (!before) return null;
    const pct = Math.round(((now - before) / before) * 100);
    return `${pct >= 0 ? '+' : ''}${pct}% vs ${month.subtract(1, 'month').format('MMM')}`;
  };
  const stat = (label, value, icon, color, note2) => (
    <Box className="glass" p="md" style={{ borderRadius: 16, flex: 1 }}>
      <Group gap={8}>{icon}<Text fz={12.5} c="dimmed" fw={600}>{label}</Text></Group>
      <Text fz={20} fw={800} c={color}>{value < 0 ? '−' : ''}{rupees(Math.abs(value))}</Text>
      {note2 && <Text fz={11} c="dimmed">{note2}</Text>}
    </Box>
  );

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Group gap={6}>
          <ActionIcon variant="subtle" radius="xl" onClick={() => setMonth(month.subtract(1, 'month'))} aria-label="Previous month"><IconChevronLeft size={18} /></ActionIcon>
          <Text fw={800} fz={17} w={150} ta="center">{month.format('MMMM YYYY')}</Text>
          <ActionIcon variant="subtle" radius="xl" disabled={isThisMonth} onClick={() => setMonth(month.add(1, 'month'))} aria-label="Next month"><IconChevronRight size={18} /></ActionIcon>
        </Group>
        {!isThisMonth && <Button size="compact-xs" variant="subtle" radius="xl" onClick={() => setMonth(dayjs().startOf('month'))}>This month</Button>}
      </Group>

      <Group gap="sm" grow align="stretch">
        {stat('Income', cur.earned, <IconTrendingUp size={16} color="#0D2D1C" />, '#0D2D1C', change(cur.earned, prev.earned))}
        {stat('Spent', cur.spent, <IconTrendingDown size={16} color="#e03131" />, '#c92a2a', change(cur.spent, prev.spent))}
        {stat('Net', cur.earned - cur.spent, <IconPigMoney size={16} color="#1971c2" />, cur.earned - cur.spent >= 0 ? '#0D2D1C' : '#c92a2a', cur.earned ? `${Math.round(((cur.earned - cur.spent) / cur.earned) * 100)}% saved` : null)}
      </Group>

      {isThisMonth && (
        <Box className="glass" p="md" style={{ borderRadius: 16 }}>
          <SegmentedControl
            value={type} onChange={setType} radius="xl" size="xs" mb="sm" fullWidth
            data={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]}
          />
          <Group gap="xs" wrap="wrap">
            <NumberInput radius="xl" placeholder="Amount ₹" hideControls w={110} value={amount} onChange={setAmount} />
            <Select radius="xl" data={CATEGORIES} value={category} onChange={(v) => v && setCategory(v)} w={140} searchable />
            <DateInput radius="xl" w={130} valueFormat="D MMM YYYY" value={date} onChange={(v) => v && setDate(dayjs(v).format('YYYY-MM-DD'))} maxDate={new Date()} />
            <TextInput radius="xl" placeholder="Note" style={{ flex: 1, minWidth: 150 }} value={note} onChange={(e) => setNote(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
            <ActionIcon size={36} radius="xl" variant="filled" color="forest" onClick={add} aria-label="Add entry"><IconPlus size={18} /></ActionIcon>
          </Group>
          <Text fz={11.5} c="dimmed" mt={6}>Tip: just tell Myth AI “spent 250 on lunch” — it lands here automatically.</Text>
        </Box>
      )}

      <Budgets byCat={thisMonth.byCat} spent={thisMonth.spent} />

      {donut.length > 0 && (
        <Box className="glass" p="md" style={{ borderRadius: 16 }}>
          <Text fw={700} fz={14} mb="xs">{month.format('MMMM')} spending by category</Text>
          <Group justify="center">
            <DonutChart data={donut} size={160} thickness={26} withTooltip tooltipDataSource="segment" />
            <Stack gap={4}>
              {donut.slice(0, 8).map((d) => {
                const before = prev.byCat[d.name] ?? 0;
                return (
                  <Group key={d.name} gap={6}>
                    <Box w={10} h={10} style={{ borderRadius: 5, background: d.color }} />
                    <Text fz={12.5}>{d.name}</Text>
                    <Text fz={12.5} fw={700}>{rupees(d.value)}</Text>
                    {before > 0 && <Text fz={11} c={d.value > before ? 'red' : 'green'}>{d.value > before ? '▲' : '▼'} {rupees(Math.abs(d.value - before))}</Text>}
                  </Group>
                );
              })}
            </Stack>
          </Group>
        </Box>
      )}

      <Group gap="xs" wrap="wrap">
        <TextInput size="xs" radius="xl" placeholder="Search entries…" leftSection={<IconSearch size={13} />} value={search} onChange={(e) => setSearch(e.currentTarget.value)} style={{ flex: 1, minWidth: 150 }} />
        <SegmentedControl size="xs" radius="xl" value={show} onChange={setShow} data={[{ value: 'all', label: 'All' }, { value: 'expense', label: 'Spent' }, { value: 'income', label: 'Income' }]} />
        <Tooltip label={`Download ${month.format('MMMM')} as a spreadsheet (CSV)`}>
          <ActionIcon size={30} radius="xl" variant="light" color="gray" disabled={!cur.rows.length} onClick={() => exportCsv(cur.rows, month)} aria-label="Export CSV"><IconDownload size={15} /></ActionIcon>
        </Tooltip>
      </Group>

      {list.length === 0 ? (
        <EmptyState kind="finance" title={search ? 'Nothing matches' : `Nothing recorded in ${month.format('MMMM')}`} hint={search ? 'Try another word.' : 'Add an expense above or tell Myth AI what you spent.'} />
      ) : (
        <Stack gap={0}>
          {list.map((t) => (
            <Group key={t.id} gap={8} wrap="nowrap" px={4} py={7} style={{ borderBottom: '1px solid rgba(20,60,40,0.07)', cursor: 'pointer' }} onClick={() => setEditing(t)}>
              <Text fz={11.5} c="dimmed" w={46} style={{ flexShrink: 0 }}>{dayjs(t.date).format('MMM D')}</Text>
              <Box style={{ flex: 1, minWidth: 0 }}>
                <Text fz={13} lineClamp={1}>{t.note || t.category}</Text>
                <Badge size="xs" variant="light" mt={2}>{t.category}</Badge>
              </Box>
              <Text fz={13} fw={700} c={t.type === 'income' ? 'green' : 'red'} style={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                {t.type === 'income' ? '+' : '−'}{rupees(t.amount)}
              </Text>
              <IconPencil size={13} color="#8a9691" style={{ flexShrink: 0 }} />
            </Group>
          ))}
        </Stack>
      )}

      <Modal opened={!!editing} onClose={() => setEditing(null)} radius="xl" title={<Text fw={700}>Edit entry</Text>}>
        {editing && <EditEntry key={editing.id} entry={editing} onClose={() => setEditing(null)} />}
      </Modal>
    </Stack>
  );
}
