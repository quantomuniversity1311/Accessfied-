import { createQaClient, type StoredTokens, type TokenStore } from '@quantum-access/api-client';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { API_URL } from '@/config';

const KEY = 'qa.session.v1';

/**
 * Native token storage: the platform keychain/keystore through expo-secure-store, readable only
 * while the device is unlocked and never synced off the device. Kept in memory too, so each
 * request does not hit the keychain.
 */
let cached: StoredTokens | null | undefined;
export const secureTokens: TokenStore = {
  async get() {
    if (cached !== undefined) return cached;
    try {
      const raw = await SecureStore.getItemAsync(KEY);
      const parsed = raw ? (JSON.parse(raw) as Partial<StoredTokens>) : null;
      cached = parsed?.accessToken && parsed.refreshToken ? { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken } : null;
    } catch {
      cached = null;
    }
    return cached;
  },
  async set(tokens) {
    cached = tokens;
    await SecureStore.setItemAsync(KEY, JSON.stringify(tokens), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  },
  async clear() {
    cached = null;
    await SecureStore.deleteItemAsync(KEY);
  },
};

export const isWeb = Platform.OS === 'web';

let expiredHandler: () => void = () => undefined;
/** The session store registers itself here, so the client can sign out when refresh fails. */
export const onSessionExpired = (handler: () => void) => {
  expiredHandler = handler;
};

/**
 * One client for the whole app. The browser build uses the server's HttpOnly cookies and a CSRF
 * header, and never sees a token; phones send a bearer token kept in secure storage.
 */
export const qa = createQaClient({
  baseUrl: API_URL,
  auth: isWeb ? { kind: 'cookie' } : { kind: 'bearer', tokens: secureTokens },
  onSessionExpired: () => expiredHandler(),
  timeoutMs: 10_000,
});
