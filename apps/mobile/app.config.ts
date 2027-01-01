import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "Relly",
  slug: "relly-pickleball",
  version: "1.0.0",
  orientation: "portrait",
  scheme: "relly",
  userInterfaceStyle: "light",
  backgroundColor: "#f7f4ee",
  ios: {
    supportsTablet: false,
    bundleIdentifier: "com.relly.pickleball",
    usesAppleSignIn: true,
    associatedDomains: ["applinks:relly.app"],
    infoPlist: {
      NSCameraUsageDescription: "Relly uses the camera to scan group invite QR codes.",
    },
  },
  android: {
    package: "com.relly.pickleball",
    adaptiveIcon: {
      backgroundColor: "#ccff00",
    },
    softwareKeyboardLayoutMode: "resize",
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        data: [
          { scheme: "https", host: "relly.app", pathPrefix: "/g/" },
          { scheme: "https", host: "relly.app", pathPrefix: "/s/" },
        ],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
  },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-apple-authentication",
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:3000",
  },
};

export default config;
