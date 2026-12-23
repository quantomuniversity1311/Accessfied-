const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expo,
  { files: ['jest.setup.js'], languageOptions: { globals: { jest: 'readonly', beforeEach: 'readonly' } } },
  { ignores: ['dist/*', '.expo/*', 'coverage/*', 'android/*', 'ios/*', 'public/*'] },
]);
