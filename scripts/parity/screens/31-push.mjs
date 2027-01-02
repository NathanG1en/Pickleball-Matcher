/**
 * Alert settings and a tapped alert (#354). A test browser can't receive push alerts, so both apps
 * get a stand-in for the phone's answer ("off", "on" or "blocked"). The settings themselves are
 * read from and saved to the server. Nothing here sends an alert.
 */
const ENDPOINT = "https://web.push.apple.com/parity-preview";

async function usePhone(page, app, state, tap) {
  if (app === "web") {
    await page.addInitScript(([answer, endpoint]) => {
      const subscription = { endpoint, unsubscribe: async () => true, toJSON: () => ({ endpoint }) };
      Object.defineProperty(window.Notification, "permission", { get: () => (answer === "blocked" ? "denied" : "default") });
      navigator.serviceWorker.getRegistration = async () => ({
        pushManager: { getSubscription: async () => (answer === "on" ? subscription : null) },
      });
    }, [state, ENDPOINT]);
    await page.route("**/api/push/subscriptions", async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), endpoints: state === "on" ? [ENDPOINT] : [] } });
    });
  } else {
    await page.evaluate(([answer, url]) => {
      if (answer !== "off") localStorage.setItem("relly_preview_push", answer === "on" ? "granted" : "blocked");
      if (url) localStorage.setItem("relly_preview_push_tap", url);
    }, [state, tap]);
  }
  await page.reload({ waitUntil: "networkidle" });
  await page.addStyleTag({ content: "nextjs-portal,#error-overlay,#error-toast{display:none!important}" });
  await page.waitForTimeout(600);
}

const press = async (page, name) => {
  await page.getByRole("button", { name }).first().click();
  await page.waitForTimeout(600);
};

const settings = (state) => async (page, app) => {
  await usePhone(page, app, state);
  if (app === "web") {
    await page.getByRole("button", { name: /more|options|account actions/i }).first().click();
    await page.getByText("Settings", { exact: true }).first().click();
  } else {
    await page.getByText("···", { exact: true }).first().click();
    await page.waitForTimeout(500);
    await page.getByText("Settings", { exact: true }).first().click();
  }
  await page.waitForTimeout(600);
  await page.getByText("Alerts", { exact: true }).first().click();
  await page.waitForTimeout(500);
  if (app === "mobile" && state === "on") {
    await page.getByRole("switch", { name: "Push notifications on this device" }).click();
    await page.waitForTimeout(1200);
  }
};

const poll = (state) => async (page, app) => {
  await usePhone(page, app, state);
  if (app === "web") {
    await page.getByRole("button", { name: /poll (options|actions)|more/i }).first().click();
    await page.getByText("Poll Notifications").first().click();
  } else {
    await page.getByText("···", { exact: true }).first().click();
    await page.waitForTimeout(500);
    await press(page, "Poll Notifications");
    if (state === "on") await press(page, "Enable notifications");
  }
  await page.waitForTimeout(1200);
};

const group = (state) => async (page, app) => {
  await usePhone(page, app, state);
  await page.getByText(/^Polls/).first().click();
  await page.waitForTimeout(500);
  await press(page, app === "web" ? /notifications o|notification settings/i : "Group notification settings");
  if (app === "mobile" && state === "on") await press(page, "Enable notifications");
  await page.waitForTimeout(1200);
};

export default (data) => [
  { name: "push-settings-off", web: "/players", mobile: "/profile", steps: settings("off") },
  { name: "push-settings-on", web: "/players", mobile: "/profile", steps: settings("on") },
  { name: "push-settings-blocked", web: "/players", mobile: "/profile", steps: settings("blocked") },
  { name: "push-group-off", path: data.group, steps: group("off") },
  { name: "push-group-on", path: data.group, steps: group("on") },
  { name: "push-poll-off", path: data.poll, steps: poll("off") },
  { name: "push-poll-on", path: data.poll, steps: poll("on") },
  // Mobile starts on Home with a tapped alert waiting, as when an alert opens a closed app.
  { name: "push-tap", web: data.poll, mobile: "/", steps: async (page, app) => {
    if (app === "mobile") await usePhone(page, app, "on", data.poll);
  } },
];
