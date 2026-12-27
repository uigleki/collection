/**
 * How a link prefetches its page's code: once half of the link is on screen, so the page change does not wait on the network.
 * React Router's "intent" does not cover touch: it waits 100 ms after a touch starts, longer than most taps last.
 * Nothing is prefetched when the browser reports Save-Data.
 */
export const prefetch =
  typeof navigator !== "undefined" &&
  (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
    ? "none"
    : "viewport";
