const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');
const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];
// Keep hierarchical lookup enabled so pnpm's virtual store dependencies of
// react-native-web and expo-router resolve from their own node_modules folder.
config.resolver.disableHierarchicalLookup = false;
// expo-sqlite ships its wa-sqlite build as a WASM asset on web.
config.resolver.assetExts = [...config.resolver.assetExts, 'wasm'];

module.exports = config;
