const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "..");

const config = getDefaultConfig(projectRoot);
config.watchFolders = [path.join(workspaceRoot, "lib"), path.join(workspaceRoot, "data")];
config.resolver.disableHierarchicalLookup = true;
config.resolver.nodeModulesPaths = [path.join(projectRoot, "node_modules")];
config.resolver.blockList = [
  new RegExp(`^${workspaceRoot.replace(/[/\\\\]/g, "[\\\\/]")}[\\\\/]node_modules[\\\\/].*`),
];

module.exports = config;
