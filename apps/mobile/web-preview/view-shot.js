// Browser stand-in for react-native-view-shot. Instead of an image file, it lays the view it was
// asked to capture over the page, so a screenshot shows what would be shared.
function captureRef(target) {
  const host = target.current ?? target;
  const copy = host.cloneNode(true);
  Object.assign(copy.style, { position: "static", zoom: String(390 / host.offsetWidth) });
  const backdrop = document.createElement("div");
  backdrop.dataset.testid = "shared-image";
  Object.assign(backdrop.style, { position: "fixed", inset: "0", zIndex: "9999", background: "#fff" });
  backdrop.append(copy);
  document.body.append(backdrop);
  return Promise.resolve("data:,");
}

module.exports = { captureRef, releaseCapture() {} };
