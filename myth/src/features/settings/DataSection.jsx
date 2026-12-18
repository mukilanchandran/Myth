// Export, import and erase.
import { Group, Text, Box, Button } from '@mantine/core';
import { IconDownload, IconUpload, IconTrash } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { useStore } from '../../store/useStore';
import { clearBlobs } from '../../store/fileStore';
import * as cloud from '../../services/cloud/netlify';
import { autoSync } from '../../services/cloud/autoSync';

export default function DataSection({ settings }) {
  const exportData = () => {
    const data = localStorage.getItem('myth-db');
    const blob = new Blob([data], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `myth-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  const importData = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      const text = await file.text();
      try {
        JSON.parse(text);
        localStorage.setItem('myth-db', text);
        window.location.reload();
      } catch {
        notifications.show({ color: 'red', title: 'Invalid file', message: 'That is not a Myth backup.' });
      }
    };
    input.click();
  };

  const resetAll = async () => {
    const synced = cloud.isConfigured(settings);
    const msg = synced
      ? 'This erases ALL your Myth data — on this device, in the cloud, and on every device that syncs with it. Export a backup first. Continue?'
      : 'This wipes ALL your Myth data on this device. Export a backup first. Continue?';
    if (!confirm(msg)) return;
    try {
      if (synced) await cloud.deleteCloudFiles(settings).catch(() => {});
      useStore.getState().resetData();      // empties every collection; auto-sync pushes the empty copy
      if (synced) await autoSync()?.flush();
      await clearBlobs();
      notifications.show({ color: 'green', title: 'Erased', message: synced ? 'Everything is gone here and in the cloud. Other devices empty on their next open.' : 'This device is empty.' });
    } catch (e) {
      notifications.show({ color: 'red', title: 'Could not erase', message: e.message });
    }
  };

  return (
    <Box className="glass" p="md" style={{ borderRadius: 16 }}>
      <Text fw={700} fz={14} mb={4}>Your data</Text>
      <Text fz={12.5} c="dimmed" mb="sm">Everything lives in this browser (plus your own cloud, if set up above) — export regularly for safety.</Text>
      <Group gap="xs">
        <Button size="xs" radius="xl" variant="light" leftSection={<IconDownload size={14} />} onClick={exportData}>Export backup</Button>
        <Button size="xs" radius="xl" variant="light" leftSection={<IconUpload size={14} />} onClick={importData}>Import</Button>
        <Button size="xs" radius="xl" variant="light" color="red" leftSection={<IconTrash size={14} />} onClick={resetAll}>Reset everything</Button>
      </Group>
    </Box>
  );
}
