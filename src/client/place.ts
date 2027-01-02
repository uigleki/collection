/**
 * Where the reader is: how far the page is scrolled, and where the keyboard goes on.
 *
 * When the address changes, every browser wants to look after both itself, in its own way and at its own moment. Here the page does, whatever the way back or forward was. So nothing else scrolls the page, moves the focus or remembers a place.
 */
import { currentLayer } from "./screen.ts";

export const scrollToPlace = (top: number) =>
  scrollTo({ top, behavior: "instant" });
export const focusOn = (el: HTMLElement | null | undefined) =>
  el?.focus({ preventScroll: true });

/** How far the page was scrolled where the reader left it, by the key of its entry in the history. */
const left = new Map<string, number>();
// A reload in between loses no place.
try {
  const kept: [string, number][] = JSON.parse(sessionStorage.scrolls ?? "[]");
  for (const [key, y] of kept) left.set(key, y);
} catch {
  // Storage may be forbidden.
}
addEventListener("pagehide", () => {
  if ("navigation" in window) leavePlace();
  try {
    sessionStorage.scrolls = JSON.stringify([...left]);
  } catch {
    // Storage may be forbidden.
  }
});

/** `key` and `y` are from before, where the address has changed already. */
export function leavePlace(
  key = navigation.currentEntry?.key,
  y: number = scrollY,
) {
  if (key) left.set(key, y);
}
export const placeOn = (entry: { key: string } | null | undefined) =>
  (entry && left.get(entry.key)) || 0;

/** Safari does not always return by itself to where a page was scrolled to before it was loaded again. */
export function returnToPlace() {
  const [loaded] = performance.getEntriesByType(
    "navigation",
  ) as PerformanceNavigationTiming[];
  const y = placeOn(navigation.currentEntry);
  if (!y || loaded?.type === "navigate") return;
  scrollToPlace(y);
  // When the fonts come and change how long the page is, Safari goes to the top by itself, in one step, about when the page has loaded.
  let at = y;
  const look = () => {
    if (scrollY === 0 && at > innerHeight / 4) scrollToPlace(at);
    else at = scrollY;
  };
  // Once the reader does something, nothing but that moves the page.
  const over = new AbortController();
  const { signal } = over;
  const end = () => over.abort();
  for (const type of ["wheel", "touchstart", "pointerdown", "keydown", "click"])
    addEventListener(type, end, { signal, passive: true });
  navigation.addEventListener("navigate", end, { signal });
  addEventListener("scroll", look, { signal });
  addEventListener("load", () => setTimeout(end, 1000), { signal });
}

/** The entry that Back leads to, if that is the home page. */
export function homeBefore() {
  const index = navigation.currentEntry?.index ?? 0;
  const before = navigation.entries()[index - 1];
  return before?.url && new URL(before.url).pathname === "/" ? before : null;
}

/** Marks a navigation to where the reader has been brought already. */
export const DONE = "done";
let turn = 0;
/** Takes a navigation over from the browser: `go` brings the reader to where they are to be, and there they stay. */
export function take(event: NavigateEvent, go: () => void) {
  const own = ++turn;
  event.intercept({
    scroll: "manual",
    focusReset: "manual",
    handler: async () => {
      if (event.info !== DONE) go();
      if (event.navigationType === "traverse") stay(own);
    },
  });
}

/** Once the address has changed, Safari still goes to the place it noted itself, Firefox does so a moment later, and it takes the focus away, though they are told not to. */
function stay(own: number) {
  const layer = currentLayer();
  const at = scrollY;
  const focused = document.activeElement as HTMLElement | null;
  const again = () => {
    // By then the reader may have gone on.
    if (own !== turn || currentLayer() !== layer) return;
    if (scrollY !== at) scrollToPlace(at);
    if (document.activeElement === document.body) focusOn(focused);
  };
  const twice = () => {
    again();
    requestAnimationFrame(again);
  };
  addEventListener("popstate", twice, { once: true });
}
