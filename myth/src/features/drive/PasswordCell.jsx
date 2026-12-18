// One saved password in the Drive list: hidden until asked for, decrypted on demand.
import { useEffect, useState } from 'react';
import { ActionIcon, Button, Text, Tooltip } from '@mantine/core';
import { IconCopy, IconEye, IconEyeOff, IconLock } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { decryptSecret, isEncrypted } from '../../services/vault';

export default function PasswordCell({ item, unlocked, onUnlock, onCopy }) {
  const [shown, setShown] = useState(null);
  useEffect(() => { setShown(null); }, [unlocked, item.enc]);

  if (!isEncrypted(item) && item.secret === undefined) {
    return <Text fz={11.5} c="dimmed" w={170}>Not encrypted yet. Open Drive on the device you saved it on.</Text>;
  }
  if (!unlocked) {
    return <Button size="compact-xs" radius="xl" variant="light" color="orange" leftSection={<IconLock size={12} />} onClick={onUnlock}>Unlock</Button>;
  }
  const withSecret = async (run) => {
    try { run(isEncrypted(item) ? await decryptSecret(item.enc) : item.secret); } catch (e) { notifications.show({ color: 'red', message: e.message }); }
  };
  return (
    <>
      <Text fz={12.5} ff="monospace" maw={150} truncate>{shown ?? '••••••••'}</Text>
      <Tooltip label={shown === null ? 'Show password' : 'Hide password'}>
        <ActionIcon size="sm" variant="subtle" aria-label={shown === null ? 'Show password' : 'Hide password'} onClick={() => (shown === null ? withSecret(setShown) : setShown(null))}>
          {shown === null ? <IconEye size={14} /> : <IconEyeOff size={14} />}
        </ActionIcon>
      </Tooltip>
      <Tooltip label="Copy password">
        <ActionIcon size="sm" variant="subtle" aria-label="Copy password" onClick={() => withSecret((s) => onCopy(s, 'Password copied'))}><IconCopy size={14} /></ActionIcon>
      </Tooltip>
    </>
  );
}
