/**
 * Captures 390x844 mobile PWA reference screenshots from the running Next.js app
 * into `output/mobile-parity/web/` for 1:1 React Native visual parity comparison.
 *
 * Usage:
 *   node apps/web/scripts/capture-mobile-parity-refs.mjs
 *
 * Optional env vars:
 *   PARITY_BASE_URL=http://127.0.0.1:3000
 *   PARITY_USERNAME=...
 *   PARITY_PASSWORD=...
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const BASE_URL = process.env.PARITY_BASE_URL || "http://127.0.0.1:3000";
const OUT_DIR = path.resolve(process.cwd(), "output/mobile-parity/web");
fs.mkdirSync(OUT_DIR, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();

async function snap(name, route) {
  await page.goto(`${BASE_URL}${route}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  const outPath = path.join(OUT_DIR, `${name}.png`);
  await page.screenshot({ path: outPath, fullPage: true });
  console.log(`Saved ${outPath}`);
}

try {
  // Public auth screens
  await snap("01-login", "/player-login");
  await snap("02-signup", "/player-signup");

  // Sign in if credentials provided, or capture signed-out home
  if (process.env.PARITY_USERNAME && process.env.PARITY_PASSWORD) {
    await page.goto(`${BASE_URL}/player-login`, { waitUntil: "networkidle" });
    await page.fill("#player-login-username", process.env.PARITY_USERNAME);
    await page.fill("#player-login-password", process.env.PARITY_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL((url) => !url.pathname.includes("player-login"), { timeout: 15_000 });
    await page.waitForTimeout(500);

    await snap("03-home", "/");
    await snap("04-groups", "/players/groups");
    await snap("05-training", "/training");
    await snap("06-players", "/players/find");
    await snap("07-profile", "/players");
  } else {
    await snap("03-home-public", "/");
  }
} finally {
  await browser.close();
}
