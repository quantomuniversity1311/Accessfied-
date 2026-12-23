module.exports = {
  preset: 'jest-expo',
  // Swaps the native half of the animation library for its JavaScript one.
  resolver: 'react-native-reanimated/jest/resolver',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  // The shared API client lives outside this app; its imports resolve from here too.
  moduleDirectories: ['node_modules', '<rootDir>/node_modules'],
  moduleNameMapper: {
    // Jest loads CommonJS, and the icon package picks its ES modules for React Native.
    '^lucide-react-native/icons/(.*)$': '<rootDir>/node_modules/lucide-react-native/dist/cjs/icons/$1.js',
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@assets/(.*)$': '<rootDir>/assets/$1',
  },
  testMatch: ['<rootDir>/__tests__/**/*.test.ts?(x)'],
};
