import Constants, { ExecutionEnvironment } from "expo-constants";
import { Platform } from "react-native";

import { canUseGoogleSignIn } from "@/lib/google-config";

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

/** False hides the button: no client id for this platform, or running in Expo Go. */
export const googleSignInAvailable = canUseGoogleSignIn(
  Platform.OS,
  { web: WEB_CLIENT_ID, ios: IOS_CLIENT_ID },
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient,
);

/** Opens Google's account picker. Answers the ID token for the server, or null when cancelled. */
export async function requestGoogleIdToken(): Promise<string | null> {
  // Loaded on use: importing the module fails where its native code isn't built in.
  const { GoogleSignin } = await import("@react-native-google-signin/google-signin");
  GoogleSignin.configure({
    webClientId: WEB_CLIENT_ID?.trim() || undefined,
    iosClientId: IOS_CLIENT_ID?.trim() || undefined,
  });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const result = await GoogleSignin.signIn();
  if (result.type === "cancelled") return null;
  // Forget the account on this device, so the next sign-in offers the picker again.
  await GoogleSignin.signOut().catch(() => {});
  if (!result.data.idToken) throw new Error("Google did not return an ID token.");
  return result.data.idToken;
}
