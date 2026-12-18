// Asks for the vault passphrase, or has the user choose one the first time.
import { useState } from 'react';
import { Stack, Text, PasswordInput, Button } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useStore } from '../../store/useStore';
import { unlockVault, encryptPlainPasswords, hasPassphrase, vaultAvailable, MIN_PASSPHRASE } from '../../services/vault';

export default function VaultUnlock({ onUnlocked }) {
  const isNew = !hasPassphrase(useStore((s) => s.drive));
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!vaultAvailable()) {
    return <Text fz={13.5}>Passwords can only be encrypted on a secure address. Open Myth over https or on localhost to use them.</Text>;
  }

  const submit = async (e) => {
    e.preventDefault();
    if (isNew && pass !== again) { setError('The two passphrases are different.'); return; }
    setBusy(true);
    setError('');
    try {
      const { drive, updateDriveItem } = useStore.getState();
      await unlockVault(pass, drive);
      const moved = await encryptPlainPasswords(drive, updateDriveItem);
      if (moved) notifications.show({ color: 'teal', message: `${moved} saved password${moved > 1 ? 's' : ''} encrypted` });
      onUnlocked?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <Stack gap="sm">
        <Text fz={13} c="dimmed">
          {isNew
            ? 'Choose a passphrase to encrypt your passwords. Myth never stores it, so nobody can recover it for you. Keep it somewhere safe.'
            : 'Enter your vault passphrase to see and save passwords.'}
        </Text>
        <PasswordInput
          label="Vault passphrase" radius="md" data-autofocus autoComplete="off" value={pass} error={error || null}
          description={isNew ? `At least ${MIN_PASSPHRASE} characters` : undefined}
          onChange={(e) => setPass(e.currentTarget.value)}
        />
        {isNew && <PasswordInput label="Repeat passphrase" radius="md" autoComplete="off" value={again} onChange={(e) => setAgain(e.currentTarget.value)} />}
        <Button type="submit" radius="xl" color="forest" loading={busy} disabled={!pass || (isNew && !again)}>
          {isNew ? 'Set passphrase' : 'Unlock'}
        </Button>
      </Stack>
    </form>
  );
}
