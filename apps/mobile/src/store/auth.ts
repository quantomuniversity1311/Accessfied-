import { ApiError, call } from '@quantum-access/api-client';
import { create } from 'zustand';
import { isWeb, onSessionExpired, qa } from '@/api/client';
import { toAccount } from '@/api/mappers';
import { resetQr } from '@/api/qrToken';
import { queryClient } from '@/api/queryClient';
import type { Account } from '@/types';

/**
 * restoring: checking a saved session at launch.
 * unreachable: a saved session exists but the server could not be asked about it.
 */
export type AuthStatus = 'restoring' | 'unreachable' | 'signedOut' | 'signedIn';

interface AuthState {
  status: AuthStatus;
  user: Account | null;
  /** Shown once on the login screen, such as after the session ended elsewhere. */
  notice: string | null;
  /** The splash plays once per launch, not after every logout. */
  splashSeen: boolean;
  restore: () => Promise<void>;
  signIn: (loginId: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  setUser: (user: Account) => void;
  clearNotice: () => void;
  finishSplash: () => void;
}

export class WrongAppError extends Error {
  override name = 'WrongAppError';
}

const signedOut = { status: 'signedOut' as const, user: null };

export const useAuthStore = create<AuthState>()((set, get) => ({
  status: 'restoring',
  user: null,
  notice: null,
  splashSeen: false,

  restore: async () => {
    set({ status: 'restoring' });
    // Phones without saved tokens need no request. The browser asks, because its cookie is unreadable.
    if (!isWeb && !(await qa.hasStoredSession())) return set(signedOut);
    try {
      const { data } = await call(() => qa.api.GET('/api/v1/me'));
      const user = toAccount(data);
      if (!user) {
        await qa.logout();
        return set(signedOut);
      }
      set({ status: 'signedIn', user });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return set(signedOut);
      // Offline or the server is down: keep the saved session and let the person retry.
      set({ status: isWeb ? 'signedOut' : 'unreachable' });
    }
  },

  signIn: async (loginId, password) => {
    const session = await qa.login(loginId.trim().toLowerCase(), password);
    const user = session.account ? toAccount(session.account) : null;
    if (!user) {
      await qa.logout();
      throw new WrongAppError('Administrator accounts use the admin dashboard.');
    }
    queryClient.clear();
    resetQr();
    set({ status: 'signedIn', user, notice: null });
  },

  signOut: async () => {
    await qa.logout();
    queryClient.clear();
    resetQr();
    set({ ...signedOut, notice: null });
  },

  setUser: (user) => set({ user }),
  clearNotice: () => set({ notice: null }),
  finishSplash: () => set({ splashSeen: true }),
}));

// The server refused the session and a refresh did not help: expired, revoked or deactivated.
onSessionExpired(() => {
  const wasSignedIn = useAuthStore.getState().status === 'signedIn';
  queryClient.clear();
  resetQr();
  useAuthStore.setState({ ...signedOut, notice: wasSignedIn ? 'Your session ended. Log in again.' : null });
});
