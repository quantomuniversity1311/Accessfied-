require('react-native-reanimated').setUpTests();

/* The camera lives in native code, which Jest does not have. */
/* A test sets globalThis.cameraGranted and presses "fake-camera" to "show" globalThis.cameraCode. */
jest.mock('expo-camera', () => {
  const { Pressable } = require('react-native');
  const React = require('react');
  return {
    CameraView: ({ onBarcodeScanned }) =>
      React.createElement(Pressable, { testID: 'fake-camera', accessibilityLabel: 'Fake camera', onPress: () => onBarcodeScanned?.({ data: globalThis.cameraCode, type: 'qr' }) }),
    useCameraPermissions: () => [{ granted: globalThis.cameraGranted === true, canAskAgain: true }, jest.fn(), jest.fn()],
  };
});

/* Native storage and randomness, stood in for by memory and Node's crypto. */
jest.mock('expo-secure-store', () => {
  const store = new Map();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
    getItemAsync: async (key) => (store.has(key) ? store.get(key) : null),
    setItemAsync: async (key, value) => void store.set(key, value),
    deleteItemAsync: async (key) => void store.delete(key),
  };
});
jest.mock('expo-crypto', () => ({ randomUUID: () => require('node:crypto').randomUUID() }));

/* Every request goes to the in-memory server in __tests__/support/server.ts. */
jest.mock('@/config', () => ({ ...jest.requireActual('@/config'), API_URL: 'http://api.test' }));
beforeEach(() => {
  global.fetch = (...args) => require('./__tests__/support/server').server.fetch(...args);
});
