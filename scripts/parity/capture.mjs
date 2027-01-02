import fs from "node:fs";
import path from "node:path";
import { ROOT, loadAll, options, slotInfo, webRequire } from "./lib.mjs";

const { chromium } = webRequire("@playwright/test");
const { slot, only, out } = options({ only: { type: "string" }, out: { type: "string" } });
const info = slotInfo(slot);
const { data } = JSON.parse(fs.readFileSync(info.stateFile));
const outDir = path.resolve(out ?? path.join(ROOT, "docs/mobile-parity/images"));
fs.mkdirSync(outDir, { recursive: true });

const wanted = only?.split(",");
const screens = (await loadAll("screens"))
  .flatMap((list) => (typeof list === "function" ? list(data) : list))
  .filter((screen) => !wanted || wanted.includes(screen.name));
const missing = wanted?.filter((name) => !screens.some((screen) => screen.name === name)) ?? [];
if (missing.length) throw new Error(`No such screen: ${missing.join(", ")}`);

// The mobile app calls the API from another origin, which a phone is free to do.
const browser = await chromium.launch({ args: ["--disable-web-security"] });
const SIZE = { width: 390, height: 844 };

async function openPage(app, username) {
  const context = await browser.newContext({
    viewport: SIZE, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: "reduce",
  });
  const page = await context.newPage();
  if (username) {
    if (app === "web") {
      await page.goto(`${info.webUrl}/player-login`, { waitUntil: "networkidle" });
      await page.fill("#player-login-username", username);
      await page.fill("#player-login-password", data.password);
      await page.click('button[type="submit"]');
      await page.waitForURL((url) => !url.pathname.includes("player-login"));
    } else {
      await context.addInitScript((token) => localStorage.setItem("relly_auth_token_v1", token), data.tokens[username]);
    }
  }
  return page;
}

/** Hides what only a development build shows, and closes the PWA's first-visit prompts. */
async function tidy(page, app, screen) {
  await page.addStyleTag({ content: "nextjs-portal,#error-overlay,#error-toast{display:none!important}" });
  if (app !== "web") return;
  for (const name of screen.keepRecapInvite ? ["Skip"] : ["Go to Home", "Skip"]) {
    const button = page.getByRole("button", { name, exact: true });
    if (!(await button.isVisible())) continue;
    await button.click();
    await page.waitForTimeout(500);
  }
}

/** Scrolls until the compact header appears. Returns the distance, or null if the screen has none. */
async function revealHeader(page, app) {
  const header = app === "web" ? page.getByTestId("mobile-scroll-header") : page.getByRole("button", { name: "Scroll to top" }).first();
  for (let top = 0; top <= 1400; top += 16) {
    const reached = await page.evaluate((y) => {
      const candidates = [document.scrollingElement, ...document.querySelectorAll("*")].filter(
        (el) => el.scrollHeight > el.clientHeight + 4 && el.clientHeight > 200
          && (el === document.scrollingElement || (el.offsetParent !== null && getComputedStyle(el).overflowY !== "visible")),
      );
      const scroller = candidates.sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0];
      if (!scroller) return -1;
      scroller.scrollTop = y;
      return scroller.scrollTop;
    }, top);
    await page.waitForTimeout(40);
    if (await header.isVisible()) {
      await page.waitForTimeout(350);
      return top;
    }
    if (reached < top - 1) return null;
  }
  return null;
}

async function shoot(app, screen) {
  const username = screen.as === undefined ? data.username : screen.as;
  const route = screen[app] ?? screen.path;
  const page = await openPage(app, username);
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error).slice(0, 160)));
  try {
    await page.goto(`${app === "web" ? info.webUrl : info.mobileUrl}${route}`, { waitUntil: "networkidle", timeout: 60_000 });
    await page.waitForTimeout(600);
    await tidy(page, app, screen);
    if (screen.steps) await screen.steps(page, app);
    if (screen.height) await page.setViewportSize({ ...SIZE, height: screen.height });
    const shots = { rest: await page.screenshot() };
    if (screen.scrolled) {
      // A short viewport lets pages with little content scroll far enough.
      await page.setViewportSize({ ...SIZE, height: 480 });
      shots.revealedAt = await revealHeader(page, app);
      shots.scrolled = await page.screenshot();
    }
    return shots;
  } catch (error) {
    await page.screenshot({ path: path.join(info.dir, `failed-${screen.name}-${app}.png`) }).catch(() => {});
    throw new Error(`${screen.name} (${app}): ${String(error).split("\n")[0]}${errors.length ? ` | ${errors[0]}` : ""}`);
  } finally {
    await page.context().close();
  }
}

async function writePair(name, web, mobile) {
  const page = await browser.newPage({ viewport: { width: 800, height: 400 }, deviceScaleFactor: 1.5 });
  const cell = (label, png) => `<figure><figcaption>${label}</figcaption><img src="data:image/png;base64,${png.toString("base64")}"></figure>`;
  await page.setContent(`<style>body{margin:0;padding:16px;display:flex;gap:16px;align-items:flex-start;background:#e8e6e1;font:700 16px system-ui}
    figure{margin:0;flex:1}figcaption{margin-bottom:8px}img{display:block;width:100%;border:1px solid #999}</style>${cell("PWA", web)}${cell("Mobile", mobile)}`);
  await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage: true });
  await page.close();
}

let failures = 0;
const queue = [...screens];
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let screen = queue.shift(); screen; screen = queue.shift()) {
    try {
      const [web, mobile] = await Promise.all([shoot("web", screen), shoot("mobile", screen)]);
      await writePair(screen.name, web.rest, mobile.rest);
      if (screen.scrolled) await writePair(`${screen.name}-scrolled`, web.scrolled, mobile.scrolled);
      const header = screen.scrolled ? ` (header at PWA ${web.revealedAt ?? "none"}, mobile ${mobile.revealedAt ?? "none"})` : "";
      console.log(`${screen.name}${header}`);
    } catch (error) {
      failures += 1;
      console.error(`FAILED ${error.message}`);
    }
  }
}));
await browser.close();
if (failures) process.exit(1);
