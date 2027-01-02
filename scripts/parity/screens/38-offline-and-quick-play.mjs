import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../lib.mjs";

/**
 * Scores entered without a connection, and Quick Session.
 *
 * The PWA has no route for Quick Session any more, only the component. Its screens are captured
 * only while a local `apps/web/src/app/temporary/page.tsx` exists; see
 * docs/mobile-parity/offline-and-quick-play.md.
 */
const hasPwaQuickSession = fs.existsSync(path.join(ROOT, "apps/web/src/app/temporary/page.tsx"));

const settle = (page, ms = 600) => page.waitForTimeout(ms);
const goOffline = async (page) => {
  await page.context().setOffline(true);
  await settle(page, 300);
};
const goOnline = async (page) => {
  await page.context().setOffline(false);
  await settle(page, 4000);
};

/** What another organizer's phone does meanwhile. */
const elsewhere = (data) => async (page, method, route, body) => {
  const pwa = new URL(page.url());
  pwa.port = `${pwa.port.slice(0, 3)}0`;
  const response = await fetch(`${pwa.origin}/api/v1${route}`, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${data.tokens.chochang}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error(`${method} ${route}: ${response.status}`);
  return (await response.json()).data;
};

const typeScore = async (page, court, team1, team2) => {
  await page.getByLabel(`Court ${court} Team 1 score`, { exact: false }).first().fill(team1);
  const second = page.getByLabel(`Court ${court} Team 2 score`, { exact: false }).first();
  await second.fill(team2);
  await second.blur();
  await settle(page, 1800);
};
const scrollToTop = async (page) => {
  await page.evaluate(() => {
    for (const element of [document.scrollingElement, ...document.querySelectorAll("*")]) element.scrollTop = 0;
  });
  await settle(page, 400);
};

const pick = async (page, slot, name) => {
  await page.getByRole("combobox", { name: slot, exact: true }).click();
  await settle(page, 300);
  await page.getByRole("option", { name: new RegExp(`^${name}`) }).click();
  await settle(page, 300);
};
const recordGame = async (page) => {
  await pick(page, "Team 1 Player 2", "Hermione Granger");
  await pick(page, "Team 2 Player 1", "Ron Weasley");
  await pick(page, "Team 2 Player 2", "Luna Lovegood");
  await page.getByLabel("Select Team 1 as Winner").click();
  await page.getByLabel("Team 2 Score").fill("7");
  await goOffline(page);
  await page.getByRole("button", { name: "Record Game Result" }).click();
  await settle(page, 1500);
};

const NAMES = ["Harry Potter", "Hermione Granger", "Ron Weasley", "Ginny Weasley", "Luna Lovegood", "Neville Longbottom", "Cho Chang"];
const namesBox = (page) => page.getByLabel(/^Player names/);
const press = async (page, name) => {
  await page.getByRole("button", { name, exact: true }).first().click();
  await settle(page);
};
const fillNames = async (page) => {
  await namesBox(page).fill(NAMES.join("\n"));
  await settle(page);
};
const startQuick = async (page) => {
  await fillNames(page);
  await press(page, "Start Quick Session");
};
const startRound = async (page) => {
  await startQuick(page);
  await press(page, "Generate First Round");
};
const finishRound = async (page) => {
  await startRound(page);
  for (const [court, team1, team2] of [[1, "11", "7"], [2, "9", "11"]]) {
    await page.getByLabel(`Court ${court} team 1 score`).fill(team1);
    await page.getByLabel(`Court ${court} team 2 score`).fill(team2);
  }
  await press(page, "Save Round");
};
const quick = (name, screen) => ({ name: `quick-${name}`, web: "/temporary", mobile: "/quick-session", as: null, ...screen });

export default (data) => {
  const { web, mobile } = data.offline;
  const both = (key) => ({ web: web[key], mobile: mobile[key], as: "chochang" });
  const call = elsewhere(data);
  return [
    { name: "offline-round", ...both("round"), height: 1250, steps: async (page) => {
      await goOffline(page);
      await typeScore(page, 1, "11", "7");
      await scrollToTop(page);
    } },
    { name: "offline-round-finished", ...both("round"), height: 1250, steps: async (page, app) => {
      await goOffline(page);
      await typeScore(page, 1, "11", "7");
      await typeScore(page, 2, "6", "11");
      const finish = page.getByRole("button", { name: /Save & Start/ }).first();
      // The PWA turns the button off once a score fails to save.
      if (app === "mobile" || (await finish.isEnabled())) await finish.click();
      await settle(page, 1500);
      await scrollToTop(page);
    } },
    { name: "offline-sent", ...both("sent"), height: 1250, steps: async (page, app) => {
      await goOffline(page);
      await typeScore(page, 1, "11", "7");
      await goOnline(page);
      if (app === "web") await typeScore(page, 1, "11", "7");
      await scrollToTop(page);
    } },
    { name: "offline-refused", ...both("changed"), steps: async (page, app) => {
      await goOffline(page);
      await typeScore(page, 1, "11", "7");
      const route = data.offline[app].changed.replace("/g/", "/groups/");
      const { startedRounds } = await call(page, "GET", route);
      const match = startedRounds.at(-1).matches.find(({ courtNumber }) => courtNumber === 1);
      await call(page, "PATCH", `${route}/matches/${match.id}`, { team1Score: 8, team2Score: 11 });
      await goOnline(page);
    } },
    { name: "offline-open-play", ...both("game"), height: 1500, steps: async (page) => {
      await recordGame(page);
      await scrollToTop(page);
    } },
    { name: "offline-open-play-ended", ...both("ended"), as: "neville", steps: async (page, app) => {
      await recordGame(page);
      const route = data.offline[app].ended.replace("/g/", "/groups/").replace("/sessions/", "/open-play/");
      await call(page, "POST", `${route}/end`, {});
      await goOnline(page);
    } },
    { name: "quick-entry-signed-out", web: "/", mobile: "/welcome", as: null },
    { name: "quick-entry-home", path: "/", height: 2900 },
    ...(hasPwaQuickSession
      ? [
          quick("setup", { height: 1000, steps: async (page) => page.evaluate(() => document.activeElement?.blur()) }),
          quick("setup-filled", { height: 1000, steps: async (page) => {
            await fillNames(page);
            await goOffline(page);
          } }),
          quick("started", { height: 1300, steps: async (page) => {
            await startQuick(page);
            await goOffline(page);
          } }),
          quick("round", { height: 1750, steps: async (page) => {
            await startRound(page);
            await goOffline(page);
            await scrollToTop(page);
          } }),
          quick("leave", { steps: async (page, app) => {
            await startRound(page);
            await scrollToTop(page);
            await page.getByRole("button", { name: app === "web" ? /Go back/ : "Back to Back" }).first().click();
            await settle(page);
          } }),
          quick("save", { as: undefined, height: 2000, steps: async (page) => {
            await finishRound(page);
            await scrollToTop(page);
          } }),
        ]
      : []),
  ];
};
