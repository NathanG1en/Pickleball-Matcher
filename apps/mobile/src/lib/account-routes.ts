import type { Href } from "expo-router";

/**
 * Links to the account recovery screens. Cast here once, because the route types in
 * `.expo/types` are refreshed only by `expo start`.
 */
const href = (value: unknown) => value as Href;

const withEmail = (pathname: string, email?: string | null) => href({ pathname, params: email ? { email } : {} });

export const accountRoutes = {
  forgotPassword: href("/forgot-password"),
  finishSignup: href("/(auth)/finish-signup"),
  resetPassword: (email?: string) => withEmail("/reset-password", email),
  verifyEmail: (email: string) => withEmail("/verify-email", email),
} as const;
