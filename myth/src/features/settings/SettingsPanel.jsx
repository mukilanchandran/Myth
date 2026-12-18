// Settings: one section per file in this folder.
import { Stack, Text, TextInput, Switch, Box, Divider } from '@mantine/core';
import { useStore } from '../../store/useStore';
import NotificationPrefs from '../notifications/NotificationPrefs';
import NotificationSection from './NotificationSection';
import CloudSection from './CloudSection';
import AiBrainSection from './AiBrainSection';
import DataSection from './DataSection';

export default function SettingsPanel() {
  const { settings, setSettings } = useStore();

  return (
    <Stack gap="lg">
      <Box className="glass" p="md" style={{ borderRadius: 16 }}>
        <Text fw={700} fz={14} mb="sm">Profile</Text>
        <TextInput
          radius="md" label="Your name" defaultValue={settings.name}
          onBlur={(e) => setSettings({ name: e.currentTarget.value || 'Friend' })}
        />
        <Switch
          mt="md" color="forest" label="Daily digest & smart reminders"
          checked={settings.notifications}
          onChange={(e) => setSettings({ notifications: e.currentTarget.checked })}
        />
      </Box>

      <NotificationSection settings={settings} setSettings={setSettings} />
      <NotificationPrefs settings={settings} setSettings={setSettings} />

      <AiBrainSection settings={settings} setSettings={setSettings} />


      <CloudSection settings={settings} setSettings={setSettings} />

      <DataSection settings={settings} />

      <Divider />
      <Text fz={11.5} c="dimmed" ta="center">Myth v1.0 · your personal OS · your data stays yours — this device, plus your own cloud if you choose</Text>
    </Stack>
  );
}
