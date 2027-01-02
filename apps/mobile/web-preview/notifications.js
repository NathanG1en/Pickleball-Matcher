// Browser stand-in for expo-notifications. Used only by the parity screenshots (scripts/parity).
// Set localStorage "relly_preview_push" to "granted" or "blocked" to choose the phone's answer.
const blocked = () => localStorage.getItem("relly_preview_push") === "blocked";
const allowed = () => localStorage.getItem("relly_preview_push") === "granted";
const status = () => ({ granted: allowed(), canAskAgain: !blocked() });

exports.DEFAULT_ACTION_IDENTIFIER = "expo.modules.notifications.actions.DEFAULT";
exports.AndroidImportance = { HIGH: 6 };
exports.setNotificationHandler = () => {};
exports.setNotificationChannelAsync = async () => null;
exports.getPermissionsAsync = async () => status();
exports.requestPermissionsAsync = async () => {
  if (!blocked()) localStorage.setItem("relly_preview_push", "granted");
  return status();
};
exports.getExpoPushTokenAsync = async () => {
  let id = localStorage.getItem("relly_preview_push_id");
  if (!id) localStorage.setItem("relly_preview_push_id", (id = `preview-${Date.now()}`));
  return { type: "expo", data: `ExponentPushToken[${id}]` };
};
exports.unregisterForNotificationsAsync = async () => {};

// A screenshot script can "tap" an alert: localStorage "relly_preview_push_tap" holds its page.
let tapped = localStorage.getItem("relly_preview_push_tap");
const response = tapped && {
  actionIdentifier: exports.DEFAULT_ACTION_IDENTIFIER,
  notification: { request: { identifier: "preview", content: { data: { url: tapped } } } },
};
exports.useLastNotificationResponse = () => (tapped ? response : null);
exports.clearLastNotificationResponse = () => {
  tapped = null;
  localStorage.removeItem("relly_preview_push_tap");
};
