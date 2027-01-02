/**
 * Captures 390x844 mobile PWA reference screenshots from the running Next.js app
 * into `output/mobile-parity/web/` for 1:1 React Native visual parity comparison.
 *
 * Each screen is captured at rest (`<name>.png`) and, when it has a scroll header, scrolled past the
 * point where that header appears (`<name>-scrolled.png`). The distance and the header's text are
 * printed so the mobile app can be checked against them.
 *
 * Usage:
 *   node apps/web/scripts/capture-mobile-parity-refs.mjs
 *
 * Optional env vars:
 *   PARITY_BASE_URL=http://127.0.0.1:3000
 *   PARITY_USERNAME=...
 *   PARITY_PASSWORD=...
 *   PARITY_ROUTES="group=/g/<id>,session-new=/g/<id>/sessions/new"  Extra signed-in screens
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

/** Scrolls until the PWA's scroll header appears, then captures it. Returns false if it has none. */
async function snapScrolled(name) {
  const header = page.getByTestId("mobile-scroll-header");
  // A short viewport lets pages with little content scroll far enough.
  await page.setViewportSize({ width: 390, height: 430 });
  try {
    for (let y = 0; y <= 1200; y += 8) {
      await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
      await page.waitForTimeout(40);
      if (!(await header.isVisible())) continue;
      // Let the header finish sliding in.
      await page.waitForTimeout(350);
      const outPath = path.join(OUT_DIR, `${name}-scrolled.png`);
      await page.screenshot({ path: outPath });
      const text = (await header.innerText()).replace(/\s*\n\s*/g, " | ");
      console.log(`Saved ${outPath} (header appears at ${y}px: ${text})`);
      return true;
    }
    return false;
  } finally {
    await page.setViewportSize({ width: 390, height: 844 });
  }
}

/** Closes the yearly recap invitation and the new-account tour, which cover the page. */
async function dismissOverlays() {
  for (const name of ["Go to Home", "Skip"]) {
    const button = page.getByRole("button", { name, exact: true });
    if (!(await button.isVisible())) continue;
    await button.click();
    await page.waitForTimeout(500);
  }
}

async function snap(name, route) {
  await page.goto(`${BASE_URL}${route}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  await dismissOverlays();
  const outPath = path.join(OUT_DIR, `${name}.png`);
  await page.screenshot({ path: outPath, fullPage: true });
  console.log(`Saved ${outPath}`);
  if (!(await snapScrolled(name))) console.log(`${name}: no scroll header`);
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

    for (const entry of (process.env.PARITY_ROUTES ?? "").split(",").filter(Boolean)) {
      const [name, route] = entry.split("=");
      await snap(name.trim(), route.trim());
    }
  } else {
    await snap("03-home-public", "/");
  }
} finally {
  await browser.close();
}
