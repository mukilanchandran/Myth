// Device notifications and background push.
import { useEffect, useState } from 'react';
import { Group, Text, TextInput, Box, Button, Divider, Code, Badge } from '@mantine/core';
import { IconBellRinging, IconBellCheck } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { notifyStatus, enableNotifications, showSystemNotification, isStandalone, enableBackgroundPush, disableBackgroundPush, getPushSubscription } from '../../services/notify';
import * as cloud from '../../services/cloud/netlify';

export default function NotificationSection({ settings, setSettings }) {
  const enabled = settings.notifications;
  const [status, setStatus] = useState(notifyStatus());
  const [busy, setBusy] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushOn, setPushOn] = useState(false);
  const [testBusy, setTestBusy] = useState(false);

  useEffect(() => { getPushSubscription().then((s) => setPushOn(!!s)); }, []);

  const togglePush = async () => {
    setPushBusy(true);
    if (pushOn) {
      await disableBackgroundPush(settings);
      setPushOn(false);
      notifications.show({ color: 'gray', message: 'Background push disabled on this device.' });
    } else {
      const res = await enableBackgroundPush(settings);
      if (res.ok) {
        setPushOn(true);
        notifications.show({ color: 'green', title: 'Background push on', message: 'Daily digests will now arrive even when the app is closed.' });
      } else {
        notifications.show({ color: 'orange', title: 'Not enabled', message: res.reason, autoClose: 9000 });
      }
    }
    setPushBusy(false);
  };

  // Round-trips through the server so it proves the whole chain: VAPID keys → push service → this device.
  const testPush = async () => {
    setTestBusy(true);
    try {
      const r = await cloud.sendTestPush(settings);
      notifications.show({
        color: r.sent ? 'green' : 'orange',
        title: 'Test push',
        message: r.sent
          ? `Sent to ${r.sent} device${r.sent === 1 ? '' : 's'} — it should appear in a moment.`
          : 'No registered device received it — enable background push on a device first.',
      });
    } catch (e) {
      notifications.show({ color: 'red', title: 'Test push failed', message: e.message, autoClose: 9000 });
    } finally { setTestBusy(false); }
  };

  const enable = async () => {
    setBusy(true);
    const res = await enableNotifications();
    setStatus(notifyStatus());
    setBusy(false);
    if (res.ok) notifications.show({ color: 'green', title: 'Notifications on', message: 'You should have just received a test notification.' });
    else notifications.show({ color: 'orange', title: 'Not enabled yet', message: res.reason, autoClose: 9000 });
  };

  const statusMeta = {
    granted: { color: 'green', label: 'Enabled on this device' },
    default: { color: 'yellow', label: 'Not enabled yet' },
    denied: { color: 'red', label: 'Blocked in system settings' },
    'needs-install': { color: 'orange', label: 'Install to Home Screen first' },
    unsupported: { color: 'gray', label: 'Not supported in this browser' },
  }[status] ?? { color: 'gray', label: status };

  return (
    <Box className="glass" p="md" style={{ borderRadius: 16 }}>
      <Group justify="space-between" mb={4}>
        <Text fw={700} fz={14}>Device notifications</Text>
        <Badge variant="light" size="sm" color={statusMeta.color}>{statusMeta.label}</Badge>
      </Group>
      <Text fz={12.5} c="dimmed" mb="sm">
        Get reminders on your lock screen like a regular app — due tasks, meetings, birthdays and habit nudges,
        plus a red badge count on the app icon.
      </Text>
      {status === 'granted' ? (
        <Button
          size="xs" radius="xl" variant="light" color="forest" leftSection={<IconBellCheck size={14} />}
          onClick={() => showSystemNotification('Myth 🔔', 'Test notification — everything is working, Boss.')}
        >
          Send a test notification
        </Button>
      ) : (
        <Button
          size="xs" radius="xl" variant="gradient" gradient={{ from: '#0D2D1C', to: '#1b5a38' }}
          leftSection={<IconBellRinging size={14} />} loading={busy} onClick={enable}
          disabled={status === 'unsupported'}
        >
          Enable notifications on this device
        </Button>
      )}
      {!enabled && (
        <Text fz={11.5} c="orange.7" mt={6}>The "Daily digest & smart reminders" switch above is off — turn it on so there is something to deliver.</Text>
      )}
      {status === 'needs-install' && (
        <Text fz={11.5} c="dimmed" mt={6}>
          iPhone: open in Safari → Share → <b>Add to Home Screen</b> → open Myth from the icon → tap this button. Requires iOS 16.4+.
        </Text>
      )}
      {status === 'denied' && (
        <Text fz={11.5} c="dimmed" mt={6}>
          {isStandalone() ? 'iPhone: Settings → Notifications → Myth → Allow Notifications.' : 'Allow notifications for this site in your browser settings.'}
        </Text>
      )}

      {status === 'granted' && (
        <>
          <Divider my="sm" />
          <Group justify="space-between" mb={4}>
            <Text fw={700} fz={13}>Background push — even when the app is closed</Text>
            <Badge variant="light" size="sm" color={pushOn ? 'green' : 'gray'}>{pushOn ? 'active on this device' : 'off'}</Badge>
          </Group>
          <Text fz={12} c="dimmed" mb={8}>
            A daily digest (8:30 AM & 7 PM IST) from your synced cloud data. Needs the one-time server setup in
            {' '}<Code fz={11}>PUSH-SETUP.md</Code> and Cloud storage connected below.
          </Text>
          <TextInput
            size="xs" radius="md" label="Push public key (VAPID)" placeholder="B… (from npx web-push generate-vapid-keys)"
            defaultValue={settings.vapidPublicKey ?? ''}
            onBlur={(e) => setSettings({ vapidPublicKey: e.currentTarget.value.trim() })}
            mb={8}
          />
          <Group gap="xs">
            <Button
              size="xs" radius="xl" loading={pushBusy}
              variant={pushOn ? 'light' : 'gradient'} color={pushOn ? 'gray' : undefined}
              gradient={{ from: '#0D2D1C', to: '#1b5a38' }}
              leftSection={<IconBellRinging size={14} />}
              onClick={togglePush}
            >
              {pushOn ? 'Disable background push' : 'Enable background push on this device'}
            </Button>
            {pushOn && (
              <Button size="xs" radius="xl" variant="subtle" loading={testBusy} onClick={testPush}>
                Send test push
              </Button>
            )}
          </Group>
        </>
      )}
    </Box>
  );
}

// "1.4 MB" / "312 KB" / "2.1 GB" — friendly byte formatting for the meters.
