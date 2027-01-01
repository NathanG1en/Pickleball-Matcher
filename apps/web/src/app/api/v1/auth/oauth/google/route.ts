import { verifyGoogleIdToken } from "@/lib/auth/native-oauth";
import { handleNativeOAuthPost } from "@/app/api/v1/auth/_lib/oauth-handler";

/** Native Google Sign-In ID token exchange for iOS and Android clients. */
export async function POST(request: Request) {
  return handleNativeOAuthPost(request, verifyGoogleIdToken);
}
