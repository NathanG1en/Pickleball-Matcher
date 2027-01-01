import { verifyAppleIdToken } from "@/lib/auth/native-oauth";
import { handleNativeOAuthPost } from "@/app/api/v1/auth/_lib/oauth-handler";

/** Sign in with Apple native ID token exchange (required by Apple App Review Guideline 4.8). */
export async function POST(request: Request) {
  return handleNativeOAuthPost(request, verifyAppleIdToken);
}
