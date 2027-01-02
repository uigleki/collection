/** On the home page the address says where in the list the reader is, so Back leads back to the overview. */
import { DONE, homeBefore, take } from "./place.ts";
import { currentLayer, isPlain } from "./screen.ts";

/** Marks a navigation that leads to the start. */
const START = "start";

/** The place in the list leaves the address, so that Back does not lead to it again. True if the browser goes back for that. */
function leave(info?: string) {
  if (!location.hash) return false;
  const before = "navigation" in window ? homeBefore() : null;
  if (before?.sameDocument && !new URL(before.url ?? "").hash) {
    // Asked for twice, it still only goes back once.
    navigation.traverseTo(before.key, { info });
    return true;
  }
  // The reader came straight here, and what lies behind is another site.
  history.replaceState(null, "", "/");
  return false;
}

/** `up` leads to the start. `taken`: the page brings the reader there itself when the address changes (`follow`). */
export function leadUp(up: HTMLElement, taken: boolean, toStart: () => void) {
  up.addEventListener("click", () => {
    // The flight waits for the address: the browser notes how far the page is scrolled as it leaves it, and may go back to that.
    if (!leave(START)) toStart();
    // Nobody takes the navigation over, and the browser scrolls first.
    else if (!taken) addEventListener("popstate", toStart, { once: true });
  });
}

interface Host {
  layer: HTMLElement;
  overview: HTMLElement;
  rowOf(id: string): HTMLElement | null;
  toList(row: HTMLElement): void;
  toOverview(from: HTMLElement | null): void;
  toStart(): void;
}
/** A link of the overview, Escape, and the browser's Back and Forward lead the reader along. */
export function follow(host: Host) {
  const { layer, overview, rowOf, toList, toOverview, toStart } = host;
  const rowAt = (url: string) => rowOf(new URL(url).hash.slice(1));
  overview.addEventListener("click", (e) => {
    if (!isPlain(e)) return;
    const link = (e.target as Element).closest<HTMLAnchorElement>("a");
    const row = link && rowAt(link.href);
    if (!link || !row) return;
    e.preventDefault();
    if ("navigation" in window)
      navigation.navigate(link.hash, {
        history: location.hash ? "replace" : "push",
        info: DONE,
      });
    else history.pushState(null, "", link.hash);
    toList(row);
  });
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || currentLayer() !== layer) return;
    const row = location.hash && rowAt(location.href);
    if (!row) return;
    if (!leave()) toOverview(row);
  });
  if (!("navigation" in window)) return;
  navigation.addEventListener("navigate", (event) => {
    if (
      !event.hashChange ||
      !event.canIntercept ||
      currentLayer() !== layer ||
      (event.info !== DONE && event.navigationType !== "traverse")
    )
      return;
    const from = rowAt(location.href);
    const to = rowAt(event.destination.url);
    take(event, () => {
      if (event.info === START) toStart();
      else if (to) toList(to);
      else toOverview(from);
    });
  });
}
