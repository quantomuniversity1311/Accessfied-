import { ApiError } from '@quantum-access/api-client';
import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

/**
 * Server state lives here, in memory only: nothing is written to disk, so a lost or shared phone
 * keeps no history or codes once the app is closed.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      gcTime: 10 * 60_000,
      // Auth and permission answers won't change on a retry.
      retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
      // Shown as "offline" with the last loaded data rather than as a spinner forever.
      networkMode: 'always',
    },
    // A scan or a password change must never be sent twice by the library.
    mutations: { retry: false, networkMode: 'always' },
  },
});

// Refetch when the app comes back to the foreground.
if (Platform.OS !== 'web') {
  focusManager.setEventListener((setFocused) => {
    const subscription = AppState.addEventListener('change', (state) => setFocused(state === 'active'));
    return () => subscription.remove();
  });
}

// Online state is learned from requests, not assumed: queries always run and fail fast offline.
onlineManager.setOnline(true);
