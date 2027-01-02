// Browser stand-in for NetInfo. Its own web version waits for connection type changes, which going
// offline in a browser doesn't always report. Phones use the real module.
const state = () => ({ type: navigator.onLine ? "wifi" : "none", isConnected: navigator.onLine, isInternetReachable: navigator.onLine });
const NetInfo = {
  fetch: async () => state(),
  addEventListener(listener) {
    const report = () => listener(state());
    window.addEventListener("online", report);
    window.addEventListener("offline", report);
    report();
    return () => {
      window.removeEventListener("online", report);
      window.removeEventListener("offline", report);
    };
  },
};
module.exports = { __esModule: true, default: NetInfo };
