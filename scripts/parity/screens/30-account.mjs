/** Account recovery and Google sign-in. Neon Auth and Google are off here; see seeds/30-account.mjs. */
const UNVERIFIED = "fredweasley";
const UNVERIFIED_EMAIL = "fredweasley@example.com";
const settle = (page) => page.waitForTimeout(600);

const press = async (page, name) => {
  await page.getByRole("button", { name, exact: true }).first().click();
  await settle(page);
};

async function enterCode(page, app, code) {
  if (app === "web") await page.locator('input[autocomplete="one-time-code"]').first().fill(code);
  else await page.locator('input[autocomplete="one-time-code"], input[inputmode="numeric"]').first().fill(code);
  await settle(page);
}

async function enterPasswords(page, password) {
  const fields = page.locator('input[type="password"]');
  await fields.nth(0).fill(password);
  await fields.nth(1).fill(password);
}

async function requestReset(page, app) {
  await page.getByPlaceholder("e.g. rally_champ or you@example.com").fill("nobody@example.com");
  await press(page, "Send Reset Code");
  await page.getByText("If that account has an email, we sent a code.").waitFor();
}

/** Answers the token exchange as the server would, because Google isn't reachable here. */
const googleAnswers = (status, body) => async (page, app) => {
  if (app === "web") return;
  await page.route("**/api/v1/auth/oauth/google", (route) =>
    route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) }));
  await press(page, "Continue with Google");
};

async function openSettings(page, app) {
  if (app === "web") await page.getByRole("button", { name: /options/i }).first().click();
  else await page.getByRole("button", { name: "···" }).click();
  await settle(page);
  await page.getByText("Settings", { exact: true }).last().click();
  await settle(page);
}

const GOOGLE_EMAIL_UNVERIFIED =
  "An account already uses this email but hasn't verified it. Sign in with your username and password (or reset your password), verify the email, then use Google.";

export default (data) => [
  { name: "forgot-password", path: "/forgot-password", as: null },
  { name: "forgot-password-sent", path: "/forgot-password", as: null, steps: requestReset },
  { name: "reset-password", path: `/reset-password?email=${UNVERIFIED_EMAIL}`, as: null },
  { name: "reset-password-no-email", path: "/reset-password", as: null },
  { name: "reset-password-link", path: "/reset-password?token=made-up-link", as: null, steps: async (page) => {
    await enterPasswords(page, "nimbus-two-thousand");
    await press(page, "Reset Password");
  } },
  { name: "reset-password-mismatch", path: `/reset-password?email=${UNVERIFIED_EMAIL}`, as: null, steps: async (page, app) => {
    await enterCode(page, app, "123456");
    await page.locator('input[type="password"]').nth(0).fill("nimbus-two-thousand");
    await page.locator('input[type="password"]').nth(1).fill("nimbus-two-thousand-and-one");
    await press(page, "Reset Password");
  } },
  { name: "reset-password-done", path: "/reset-password?email=reset@example.com", as: null, steps: async (page, app) => {
    await enterCode(page, app, data.recovery[app].code);
    await enterPasswords(page, data.password);
    await press(page, "Reset Password");
    await page.getByText("Your password has been reset.").waitFor();
  } },
  { name: "verify-email", path: `/verify-email?email=${UNVERIFIED_EMAIL}`, as: UNVERIFIED },
  { name: "verify-email-signed-out", path: "/verify-email", as: null },
  { name: "verify-email-wrong", path: `/verify-email?email=${UNVERIFIED_EMAIL}`, as: UNVERIFIED, steps: async (page, app) => {
    await enterCode(page, app, "000000");
    await page.getByText("This email verification link is invalid or has expired.").waitFor();
    await settle(page);
  } },
  { name: "verify-email-resent", path: `/verify-email?email=${UNVERIFIED_EMAIL}`, as: UNVERIFIED, steps: async (page) => {
    await press(page, "Send a new code");
    await page.getByText("Fresh code on its way. Check your inbox.").waitFor();
    await settle(page);
  } },
  { name: "verify-email-done", web: "/verify-email?email=georgeweasley@example.com", mobile: "/verify-email?email=percyweasley@example.com", as: UNVERIFIED, steps: async (page, app) => {
    await enterCode(page, app, data.recovery[app].code);
    await page.getByText(/^Email verified!$/i).waitFor();
    await page.waitForTimeout(2500);
  } },
  { name: "profile-no-email", web: "/players", mobile: "/profile" },
  { name: "profile-add-email", web: "/players", mobile: "/profile", steps: (page, app) => press(page, app === "web" ? "Add email →" : "Add email") },
  { name: "profile-email-unverified", web: "/players", mobile: "/profile", as: UNVERIFIED },
  { name: "profile-change-email", web: "/players", mobile: "/profile", as: UNVERIFIED, steps: (page) => press(page, "Change email") },
  { name: "settings-email", web: "/players", mobile: "/profile", as: UNVERIFIED, steps: openSettings },
  { name: "settings-password-wrong", web: "/players", mobile: "/profile", steps: async (page, app) => {
    await openSettings(page, app);
    await page.getByPlaceholder("Enter current password").fill("not-the-password");
    await page.getByPlaceholder("At least 10 characters").fill("nimbus-two-thousand");
    await page.getByPlaceholder("Re-enter new password").fill("nimbus-two-thousand");
    await press(page, "Update Password");
    await page.getByText("Current password is incorrect.").waitFor();
  } },
  // The PWA reads the Google sign-in from a signed cookie only Neon Auth can start, so its side stays on Sign In.
  { name: "google-finish-signup", web: "/player-login", mobile: "/login", as: null, steps: googleAnswers(200, { ok: true, data: {
    status: "needs_profile", provider: "google", email: "colin@example.com", suggestedName: "Colin Creevey", suggestedUsername: "colin",
  } }) },
  { name: "google-unverified-email", web: `/player-login?error=${encodeURIComponent(GOOGLE_EMAIL_UNVERIFIED)}`, mobile: "/login", as: null,
    steps: googleAnswers(409, { ok: false, code: "conflict", error: GOOGLE_EMAIL_UNVERIFIED }) },
];
