/** What every part of the script needs to know about the page and the reader's place on it. */

export const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");
export const reduced = () => lessMotion.matches;

export const night = matchMedia("(prefers-color-scheme: dark)");
const { dataset: chosen } = document.documentElement;
/** The visitor's choice, or else the system's. */
export const isDark = () =>
  chosen.theme ? chosen.theme === "dark" : night.matches;
/** The visitor has stopped what moves without being asked to. */
export const paused = () => "paused" in chosen;

/** A key is held that makes something else of a click or of another key. */
export const modified = (e: MouseEvent | KeyboardEvent) =>
  e.altKey || e.ctrlKey || e.metaKey || e.shiftKey;
/** A click that leads where its link says, in this window. */
export const isPlain = (e: MouseEvent) =>
  !e.defaultPrevented && !e.button && !modified(e);

/** The page the reader is on: every other one is set aside. */
export const currentLayer = () =>
  document.querySelector<HTMLElement>("[data-layer]:not([data-out])");
/** Takes a page out of the document's flow. It is seen as if the document were scrolled to `y`. */
export function setAside(layer: HTMLElement, y: number) {
  layer.dataset.out = "";
  layer.style.cssText = `position:fixed;z-index:0;left:0;right:0;top:${-y}px`;
}
/** Where a page that is set aside seems to be scrolled to. */
export const asideAt = (layer: HTMLElement) =>
  -Number.parseFloat(layer.style.top) || 0;
/** Puts a page into the flow, over the one that was there. */
export function bringIn(layer: HTMLElement) {
  delete layer.dataset.out;
  layer.inert = false;
  layer.style.cssText = "position:relative;z-index:1";
}

/** A cover not yet loaded fades in over its placeholder; one already loaded shows at once. */
export function prepareCovers(root: ParentNode) {
  for (const img of root.querySelectorAll<HTMLImageElement>("[data-art]"))
    if (!img.complete) {
      img.style.opacity = "0";
      const show = () => {
        img.style.opacity = "";
      };
      img.addEventListener("load", show, { once: true });
      img.addEventListener("error", show, { once: true });
    }
}

/** Runs once the page has painted and the browser has nothing else to do. */
export const whenIdle = (run: () => void) => {
  const idle = () =>
    "requestIdleCallback" in window
      ? requestIdleCallback(run, { timeout: 1500 })
      : setTimeout(run, 200);
  if (document.readyState === "complete") idle();
  else addEventListener("load", idle, { once: true });
};

export const onScreen = (r: DOMRect) =>
  r.width > 0 &&
  r.bottom > 0 &&
  r.top < innerHeight &&
  r.right > 0 &&
  r.left < innerWidth;

/** How far down its page an element stands, whatever moves it or the page at the moment. */
export function topOf(el: HTMLElement) {
  let y = 0;
  for (
    let at: HTMLElement | null = el;
    // Where a page is that is set aside says only how far it was scrolled.
    at && !("layer" in at.dataset);
    at = at.offsetParent as HTMLElement | null
  )
    y += at.offsetTop;
  return y;
}
