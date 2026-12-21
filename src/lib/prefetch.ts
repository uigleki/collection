/**
 * How a link prefetches its page's code: on hover, focus or touch, so the page change does not wait on the network.
 * Nothing is prefetched when the browser reports Save-Data.
 */
export const prefetch =
  typeof navigator !== "undefined" &&
  (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
    ? "none"
    : "intent";
