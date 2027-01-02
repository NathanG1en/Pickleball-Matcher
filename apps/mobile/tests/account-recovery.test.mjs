import assert from "node:assert/strict";
import test from "node:test";

import { canUseGoogleSignIn } from "../src/lib/google-config.ts";
import { isCompleteOtp, otpDigits, recoveryEmailStatus, resetPasswordProblem } from "../src/lib/recovery-email.ts";
import { pendingSignupFrom, socialSignInError, socialSignupError } from "../src/lib/social-sign-in.ts";

const IOS_ID = "000-made-up.apps.googleusercontent.com";
const apiError = (code, message) => Object.assign(new Error(message), { name: "ApiClientError", code });

test("Google sign-in is offered only where a client id is set", () => {
  assert.equal(canUseGoogleSignIn("ios", { ios: IOS_ID }, false), true);
  assert.equal(canUseGoogleSignIn("ios", { web: IOS_ID }, false), false);
  assert.equal(canUseGoogleSignIn("ios", { ios: "not-a-client-id" }, false), false);
  assert.equal(canUseGoogleSignIn("android", { web: IOS_ID }, false), true);
  assert.equal(canUseGoogleSignIn("android", { ios: IOS_ID, web: " " }, false), false);
  assert.equal(canUseGoogleSignIn("ios", { ios: IOS_ID, web: IOS_ID }, true), false);
});

test("a pasted code keeps its digits", () => {
  assert.equal(otpDigits("Your code: 123 456."), "123456");
  assert.equal(otpDigits("12345678"), "123456");
  assert.equal(isCompleteOtp("12345"), false);
  assert.equal(isCompleteOtp("123456"), true);
});

test("a reset needs a code or link, an email and matching passwords", () => {
  const valid = { code: "123456", email: "player@example.com", password: "test-password-1", confirmPassword: "test-password-1" };
  assert.equal(resetPasswordProblem(valid), null);
  assert.equal(resetPasswordProblem({ ...valid, token: "link", code: "", email: "" }), null);
  assert.equal(resetPasswordProblem({ ...valid, code: "123" }), "Fill in all 6 digits of the reset code.");
  assert.equal(resetPasswordProblem({ ...valid, email: " " }), "Enter your email address.");
  assert.equal(resetPasswordProblem({ ...valid, confirmPassword: "other" }), "Passwords do not match.");
  assert.equal(resetPasswordProblem({ ...valid, password: "short", confirmPassword: "short" }), "Password must be at least 10 characters.");
});

test("the recovery card follows the account's email", () => {
  assert.equal(recoveryEmailStatus({ email: null, emailVerified: false }), "missing");
  assert.equal(recoveryEmailStatus({ email: "player@example.com", emailVerified: false }), "unverified");
  assert.equal(recoveryEmailStatus({ email: "player@example.com", emailVerified: true }), "verified");
});

test("social sign-in shows the server's refusal but never a raw token error", () => {
  const unverified = "An account already uses this email but hasn't verified it.";
  assert.equal(socialSignInError("google", apiError("conflict", unverified)), unverified);
  assert.equal(socialSignInError("google", apiError("invalid_oauth_token", 'unexpected "aud" claim value')), "Google sign-in didn't finish. Please try again.");
  assert.match(socialSignInError("apple", new Error("DEVELOPER_ERROR")), /^Apple sign-in is unavailable/);
  assert.match(socialSignupError("google", apiError("invalid_oauth_token", '"exp" claim')), /timed out/);
});

test("a first sign-in keeps what the server suggests", () => {
  assert.deepEqual(
    pendingSignupFrom("made-up-token", { status: "needs_profile", provider: "google", email: "player@example.com", suggestedName: null, suggestedUsername: "player" }),
    { provider: "google", idToken: "made-up-token", email: "player@example.com", suggestedName: "", suggestedUsername: "player" },
  );
});
