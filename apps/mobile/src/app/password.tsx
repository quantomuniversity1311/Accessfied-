import { ChangePasswordScreen } from '@/components/account/ChangePasswordScreen';

/** Shown alone after a login with a temporary password. */
export default function RequiredPasswordChange() {
  return <ChangePasswordScreen forced />;
}
