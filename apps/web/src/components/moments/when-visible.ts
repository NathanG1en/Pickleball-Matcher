/** Runs once when the element is first on screen. Returns a cleanup for effects. */
export function whenVisible(element: Element, run: () => void) {
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    run();
  });
  observer.observe(element);
  return () => observer.disconnect();
}
