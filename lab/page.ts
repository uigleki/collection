/** What every script of the prototypes needs to know about the page. */

export const reduced = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The page the reader is on: the other one, if any, is on its way out. */
export const currentLayer = () =>
  document.querySelector<HTMLElement>("[data-layer]:not([data-out])");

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

/** Runs once the page has painted and the browser is idle: nothing here may delay the first tap. */
export const whenIdle = (run: () => void) => {
  const idle = () =>
    "requestIdleCallback" in window
      ? requestIdleCallback(run, { timeout: 1500 })
      : setTimeout(run, 200);
  if (document.readyState === "complete") idle();
  else addEventListener("load", idle, { once: true });
};
