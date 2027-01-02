/**
 * The push services browsers use. A device's address comes from the browser, and the server later
 * sends requests to it, so any other address could point the server somewhere it shouldn't go (#313).
 */
const PUSH_SERVICE_HOSTS = [
  "fcm.googleapis.com", // Chrome, Edge on Android, Samsung Internet, Brave, Opera
  "android.googleapis.com", // older Chrome
  "jmt17.google.com", // some Chrome installs
  "updates.push.services.mozilla.com", // Firefox
];
const PUSH_SERVICE_SUFFIXES = [
  ".push.apple.com", // Safari and iPhone home screen apps
  ".notify.windows.com", // Edge on Windows
  ".push.services.mozilla.com",
];

export function isPushServiceEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password) return false;
  return PUSH_SERVICE_HOSTS.includes(url.hostname)
    || PUSH_SERVICE_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix));
}

/** What `getExpoPushTokenAsync` returns in the mobile app. */
export function isExpoPushToken(token: string): boolean {
  return /^Expo(nent)?PushToken\[[\w-]{1,100}\]$/.test(token);
}
