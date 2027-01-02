/** Google sign-in settings. No imports, so tests can use it directly. */

const CLIENT_ID_SUFFIX = ".apps.googleusercontent.com";

export interface GoogleClientIds {
  readonly web?: string;
  readonly ios?: string;
}

/** Without the full client id, the iOS build has no address for Google to return to. */
function isGoogleClientId(id: string | undefined): boolean {
  const trimmed = id?.trim() ?? "";
  return trimmed.endsWith(CLIENT_ID_SUFFIX) && trimmed.length > CLIENT_ID_SUFFIX.length;
}

/**
 * Whether to offer Google sign-in. iOS signs in with its own client id. Android asks for a token
 * addressed to the web client id. Expo Go has no Google module.
 */
export function canUseGoogleSignIn(platform: string, ids: GoogleClientIds, isExpoGo: boolean): boolean {
  if (isExpoGo) return false;
  return platform === "ios" ? isGoogleClientId(ids.ios) : isGoogleClientId(ids.web);
}
