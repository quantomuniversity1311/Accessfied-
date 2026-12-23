// Metro configuration: the app also bundles the shared API client in packages/api-client.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const apiClient = path.resolve(__dirname, '../../packages/api-client');

// Watch the shared package so edits reload, and resolve its bare imports (openapi-fetch) from this
// app's node_modules: the repo root has its own copy for the admin app, outside Metro's view.
config.watchFolders = [...(config.watchFolders ?? []), apiClient];
const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = defaultResolve ?? context.resolveRequest;
  if (context.originModulePath.startsWith(apiClient) && !moduleName.startsWith('.')) {
    return resolve({ ...context, originModulePath: path.join(__dirname, 'package.json') }, moduleName, platform);
  }
  return resolve(context, moduleName, platform);
};

module.exports = config;
