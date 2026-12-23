import { ApiError, call } from '@quantum-access/api-client';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Banner, Button, FormScreen, PasswordRules, TextField } from '@/components/ui';
import { isWeb, qa, secureTokens } from '@/api/client';
import { toAccount } from '@/api/mappers';
import { useAuthStore } from '@/store/auth';
import { showToast } from '@/store/toast';
import { checkPassword, passwordReady } from '@/utils/password';

/**
 * Shared by both roles. Each has its own route, so the guards still apply. When the
 * administration office set a temporary password, this is the only screen until it is changed.
 */
export function ChangePasswordScreen({ forced = false }: { forced?: boolean }) {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const signOut = useAuthStore((state) => state.signOut);
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<{ current?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const check = checkPassword(password, repeat, user?.loginId ?? '');
  const ready = current.length > 0 && passwordReady(check);

  const save = async () => {
    if (!ready || busy) return;
    setError({});
    setBusy(true);
    try {
      const { data } = await call(() => qa.api.POST('/api/v1/auth/change-password', { body: { currentPassword: current, newPassword: password } }));
      // Changing the password ends every other session and starts a new one here.
      if (!isWeb && data.accessToken && data.refreshToken) await secureTokens.set({ accessToken: data.accessToken, refreshToken: data.refreshToken });
      const account = data.account ? toAccount(data.account) : null;
      if (account) setUser(account);
      showToast('Password saved');
      if (!forced) router.back();
    } catch (problem) {
      const failure = problem instanceof ApiError ? problem : new ApiError(0, {});
      if (failure.fields?.currentPassword || failure.fields?.newPassword) {
        setError({ current: failure.fields.currentPassword, password: failure.fields.newPassword });
      } else {
        setError({ form: failure.status === 0 ? 'You’re offline. Connect, then try again.' : failure.message });
      }
      setBusy(false);
    }
  };

  return (
    <FormScreen
      title={forced ? 'Choose a new password' : 'Change password'}
      intro={forced ? 'You logged in with a temporary password. Choose your own to continue.' : 'You’ll stay logged in on this device. Other devices will be logged out.'}
      onBack={forced ? undefined : () => router.back()}>
      {error.form ? <Banner icon="alert" text={error.form} /> : null}
      <TextField label={forced ? 'Temporary password' : 'Current password'} password value={current} onChangeText={setCurrent} error={error.current} autoComplete="current-password" textContentType="password" />
      <TextField label="New password" password value={password} onChangeText={setPassword} error={error.password} autoComplete="new-password" textContentType="newPassword" maxLength={128} />
      <TextField label="Type it again" password value={repeat} onChangeText={setRepeat} autoComplete="new-password" textContentType="newPassword" returnKeyType="done" maxLength={128} onSubmitEditing={() => void save()} />
      <PasswordRules check={check} />
      <Button label="Save password" onPress={() => void save()} disabled={!ready} loading={busy} />
      {forced ? <Button label="Log out" variant="secondary" onPress={() => void signOut()} /> : null}
    </FormScreen>
  );
}
