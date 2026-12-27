/**
 * How a link prefetches its page's code: when the link comes on screen, so the page change does not wait on the network.
 * Hover is too late a signal for touch: a phone has none, and React Router waits 100 ms after a touch starts, longer than most taps last.
 * It costs little: every work page shares one module.
 * Nothing is prefetched when the browser reports Save-Data.
 */
export const prefetch =
  typeof navigator !== "undefined" &&
  (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
    ? "none"
    : "viewport";
