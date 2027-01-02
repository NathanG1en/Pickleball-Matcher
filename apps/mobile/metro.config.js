const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

// Watch workspace packages so edits to @relly/core, @relly/design-tokens, and
// @relly/api-client hot-reload cleanly in Expo.
config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(monorepoRoot, "node_modules"),
];
config.resolver.unstable_enableSymlinks = true;
config.resolver.unstable_enablePackageExports = true;

// The browser build exists only for parity screenshots (scripts/parity). These modules have no
// browser version, so it uses small stand-ins. iOS and Android are not affected.
const WEB_PREVIEW_MODULES = {
  "expo-notifications": path.join(projectRoot, "web-preview/notifications.js"),
  "expo-secure-store": path.join(projectRoot, "web-preview/secure-store.js"),
  "@react-native-community/netinfo": path.join(projectRoot, "web-preview/netinfo.js"),
  "@react-native-google-signin/google-signin": path.join(projectRoot, "web-preview/google-signin.js"),
  "lottie-react-native": path.join(projectRoot, "web-preview/lottie.js"),
  "react-native-view-shot": path.join(projectRoot, "web-preview/view-shot.js"),
};
config.resolver.resolveRequest = (context, moduleName, platform) =>
  platform === "web" && WEB_PREVIEW_MODULES[moduleName]
    ? { type: "sourceFile", filePath: WEB_PREVIEW_MODULES[moduleName] }
    : context.resolveRequest(context, moduleName, platform);

module.exports = withNativeWind(config, { input: "./global.css" });
