// Cloud storage & sync: the key, the device link and what is stored.
import { useEffect, useState } from 'react';
import { Stack, Group, Text, TextInput, Box, Button, Code, PasswordInput, Badge } from '@mantine/core';
import { IconDownload, IconUpload, IconRefresh, IconBellRinging, IconDatabase, IconFiles, IconLink } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { useStore } from '../../store/useStore';
import * as cloud from '../../services/cloud/netlify';

const fmtBytes = (b) => {
  if (!b) return '0 KB';
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(b < 10 * 1024 * 1024 ? 2 : 1)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

// Usage snapshot. Netlify Blobs has no fixed free storage quota — storage and
// transfer draw on the plan's monthly credits (Free: 300) — so this shows plain
// sizes rather than meters against a ceiling.
function StorageStatusCard({ status, loading, onRefresh, localFileCount }) {
  if (!status && !loading) return null;
  const db = status?.db;
  const files = status?.files;
  const notSynced = files && localFileCount > files.count;
  return (
    <Box p="sm" style={{ borderRadius: 12, background: 'rgba(255,255,255,0.45)', border: '1px solid rgba(255,255,255,0.55)' }}>
      <Group justify="space-between" mb={8}>
        <Text fw={700} fz={13}>Storage status — Netlify Blobs</Text>
        <Button size="compact-xs" radius="xl" variant="subtle" leftSection={<IconRefresh size={12} />} loading={loading} onClick={onRefresh}>
          Refresh
        </Button>
      </Group>
      {!status ? (
        <Text fz={12} c="dimmed">Measuring cloud usage…</Text>
      ) : (
        <Stack gap={8}>
          <Group justify="space-between" wrap="nowrap">
            <Group gap={6} wrap="nowrap">
              <IconDatabase size={13} color="#1b5a38" />
              <Text fz={12} fw={600}>Platform data (backup)</Text>
            </Group>
            <Text fz={11.5} c="dimmed" ta="right">{fmtBytes(db.cloudBytes)} in cloud · {fmtBytes(db.localBytes)} on this device</Text>
          </Group>
          <Group justify="space-between" wrap="nowrap">
            <Group gap={6} wrap="nowrap">
              <IconFiles size={13} color="#7048e8" />
              <Text fz={12} fw={600}>Documents ({files.count} file{files.count === 1 ? '' : 's'})</Text>
            </Group>
            <Text fz={11.5} c="dimmed" ta="right">{fmtBytes(files.bytes)}{files.largestBytes ? ` · largest ${fmtBytes(files.largestBytes)}` : ''}</Text>
          </Group>
          <Group justify="space-between" wrap="nowrap">
            <Group gap={6} wrap="nowrap">
              <IconBellRinging size={13} color="#e8590c" />
              <Text fz={12} fw={600}>Background push</Text>
            </Group>
            <Text fz={11.5} c="dimmed" ta="right">
              {status.devices} device{status.devices === 1 ? '' : 's'} registered · server {status.pushReady ? 'ready' : 'not set up (PUSH-SETUP.md)'}
            </Text>
          </Group>
          {notSynced && (
            <Text fz={11.5} c="dimmed">{localFileCount - files.count} file{localFileCount - files.count === 1 ? '' : 's'} on this device not in the cloud yet — press "Upload to cloud".</Text>
          )}
          <Text fz={11} c="dimmed">
            No fixed storage cap on Netlify's Free plan — uploads and downloads draw on its 300 monthly credits (about 15 GB of transfer).
          </Text>
        </Stack>
      )}
    </Box>
  );
}

export default function CloudSection({ settings, setSettings }) {
  const [status, setStatus] = useState(null); // cloud.connect() result | null
  const [error, setError] = useState('');
  const [storage, setStorage] = useState(null); // result of cloud.storageStatus
  const [storageBusy, setStorageBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [keyDraft, setKeyDraft] = useState(settings.cloudKey ?? '');
  const configured = cloud.isConfigured(settings);
  const connected = !!status?.ok;
  const localFileCount = useStore((s) => s.files.length);

  const loadStorage = async () => {
    setStorageBusy(true);
    try { setStorage(await cloud.storageStatus(settings)); }
    catch { setStorage(null); }
    finally { setStorageBusy(false); }
  };

  const loadStatus = async () => {
    if (!configured) { setStatus(null); setStorage(null); setError(''); return; }
    try {
      setStatus(await cloud.connect(settings));
      setError('');
      loadStorage();
    } catch (e) {
      setStatus(null);
      setStorage(null);
      setError(e.message);
    }
  };

  useEffect(() => { loadStatus(); }, [settings.cloudKey, settings.cloudUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn, doneMsg) => {
    setBusy(true);
    try {
      const result = await fn();
      if (doneMsg) notifications.show({ color: 'green', title: 'Cloud', message: doneMsg(result) });
      await loadStatus();
      return result;
    } catch (e) {
      notifications.show({ color: 'red', title: 'Cloud error', message: e.message, autoClose: 9000 });
      return null;
    } finally { setBusy(false); }
  };

  const progress = (msg) => notifications.show({ id: 'cloud-progress', color: 'blue', title: 'Cloud sync', message: msg, autoClose: 4000 });

  // Saving the key re-runs loadStatus through the effect; an unchanged key retries directly.
  const doConnect = () => {
    const k = keyDraft.trim();
    if (k !== (settings.cloudKey ?? '')) setSettings({ cloudKey: k });
    else loadStatus();
  };

  const doUpload = () => run(
    async () => cloud.syncUp(settings, progress),
    (r) => `Backup complete — platform data + ${r.files} new file${r.files === 1 ? '' : 's'} uploaded ✓`,
  );

  const doDownload = async () => {
    if (!confirm('Download the CLOUD copy onto THIS device? Local changes made since your last upload will be replaced. Continue?')) return;
    const r = await run(async () => cloud.syncDown(settings, progress));
    if (r) window.location.reload();
  };

  const doDisconnect = () => {
    setSettings({ cloudKey: '' });
    setKeyDraft('');
    setStatus(null);
    setStorage(null);
    setError('');
  };

  return (
    <Box className="glass" p="md" style={{ borderRadius: 16 }}>
      <Group justify="space-between" mb={4}>
        <Text fw={700} fz={14}>Cloud storage & sync — free (Netlify)</Text>
        <Badge variant="light" size="sm" color={connected ? 'green' : configured ? 'yellow' : 'gray'}>
          {connected ? 'connected' : configured ? 'not connected' : 'not set up'}
        </Badge>
      </Group>
      <Text fz={12.5} c="dimmed" mb="sm">
        Once a sync key is set, sync is automatic: every change is pushed within seconds, and each device pulls the latest
        copy when it opens or comes back to the front. The same key on any device shows the same data. Setup once: in
        Netlify open <b>Site configuration → Environment variables</b>, add <Code>MYTH_SYNC_KEY</Code> = a long passphrase
        you invent (12+ characters), trigger a new deploy, then paste the same passphrase here.
      </Text>
      <Stack gap="sm">
        <Group gap="xs" align="flex-end" wrap="nowrap">
          <PasswordInput
            radius="md" label="Sync key" placeholder="the MYTH_SYNC_KEY you set in Netlify" style={{ flex: 1 }}
            value={keyDraft}
            onChange={(e) => setKeyDraft(e.currentTarget.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') doConnect(); }}
          />
          <Button radius="xl" variant="light" color="forest" disabled={keyDraft.trim().length < 12} onClick={doConnect}>
            {connected ? 'Reconnect' : 'Connect'}
          </Button>
        </Group>
        <TextInput
          size="xs" radius="md" label="Site URL (optional)"
          description="Only when the app is NOT opened from its Netlify address (Vite dev server, Docker, GitHub Pages) — e.g. https://your-site.netlify.app"
          placeholder="leave empty when the app runs on Netlify"
          defaultValue={settings.cloudUrl ?? ''}
          onBlur={(e) => setSettings({ cloudUrl: e.currentTarget.value.trim() })}
        />
        {error && <Text fz={12} c="red.7">{error}</Text>}
        {connected && (
          <>
            <Text fz={12.5} c="dimmed">
              Connected
              {status.backup?.updatedAt ? ` · last cloud backup ${new Date(status.backup.updatedAt).toLocaleString()}` : ' · no cloud backup yet'}
            </Text>
            <Group gap="xs">
              <Button
                size="xs" radius="xl" color="forest" leftSection={<IconLink size={14} />}
                onClick={() => {
                  const link = `${(settings.cloudUrl || window.location.origin).replace(/\/+$/, '')}/?sync=${encodeURIComponent(settings.cloudKey.trim())}`;
                  navigator.clipboard?.writeText(link).then(
                    () => notifications.show({ color: 'green', title: 'Device link copied', message: 'Open it once on another phone or laptop — it connects by itself. Anyone with this link can see your data, so share it only with yourself.' }),
                    () => prompt('Copy this link and open it on the other device:', link),
                  );
                }}
              >
                Copy device link
              </Button>
              <Button size="xs" radius="xl" variant="light" color="forest" leftSection={<IconUpload size={14} />} loading={busy} onClick={doUpload}>
                Push now
              </Button>
              <Button size="xs" radius="xl" variant="light" leftSection={<IconDownload size={14} />} loading={busy} onClick={doDownload}>
                Pull cloud copy
              </Button>
              <Button size="xs" radius="xl" variant="subtle" color="gray" disabled={busy} onClick={doDisconnect}>Disconnect</Button>
            </Group>
            <StorageStatusCard status={storage} loading={storageBusy} onRefresh={loadStorage} localFileCount={localFileCount} />
          </>
        )}
      </Stack>
    </Box>
  );
}

// The Planner's research brain: ChatGPT for destination research when a key
// is pasted here, otherwise the same AI the chat uses.
