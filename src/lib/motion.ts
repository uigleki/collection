import { type SpringOptions, spring } from "motion";

/**
 * The site's spring constants.
 *
 * One spring per kind of motion, each named below.
 * Every motion of a kind uses that constant, so the same motion never gets slightly different values in different files (60/18 here, 65/19 there).
 * DESIGN.md requires the site to be internally coherent.
 *
 * Scroll-driven reveals use no spring and no duration: the scroll position is their timeline (index.css: .reveal).
 */

/** The reader's reduced-motion preference, for code outside React. */
export const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)");

/** Display text (the largest type) sliding up into place behind its mask. */
const RISE = { stiffness: 60, damping: 18 } as const satisfies SpringOptions;

/** A block of body content entering when its page mounts. */
const ENTER = { stiffness: 70, damping: 20 } as const satisfies SpringOptions;

/** Live cursor tracking: stiff enough to feel attached to the pointer. */
export const FOLLOW = { stiffness: 160, damping: 20 } as const;

/**
 * An element moving across the page: a cover between its home-page row and its work page, and a work page sliding to the previous or next work.
 * Slightly underdamped: it overshoots a little before it stops, and a move reversed halfway keeps its velocity through the reversal.
 */
export const MOVE = { type: "spring", stiffness: 190, damping: 26 } as const;

/**
 * The cross-fade between two pages.
 * Opacity only: the pages overlap while it runs, and a transform on a page would also move its position:fixed controls.
 * Fast, so the reader does not wait for it, and interruptible, because a spring continues from the current opacity.
 */
export const PAGE_FADE = {
  type: "spring",
  stiffness: 260,
  damping: 34,
} as const;

/** Hover on a control: a small overshoot, then rest. */
const HOVER = { stiffness: 300, damping: 24 } as const satisfies SpringOptions;

/** A press: stiff, so the control responds immediately. */
const PRESS = { stiffness: 900, damping: 50 } as const satisfies SpringOptions;

/**
 * The springs CSS uses, as custom properties (index.css reads --spring-<name>), so a CSS entrance or hover and a Motion spring share one definition.
 * Each value is a duration and a linear() easing, so it fills the duration and easing of a transition or animation shorthand.
 * The build sets them on <body> (src/app/root.tsx), because a page is painted and its entrance animations start before any script runs.
 * On <body>, not <html>: they are kilobytes long, and before <head> they would push the page's charset declaration past where a browser looks for it.
 */
export function cssSprings(): Record<`--spring-${string}`, string> {
  return Object.fromEntries(
    (
      [
        ["rise", RISE],
        ["enter", ENTER],
        ["hover", HOVER],
        ["press", PRESS],
      ] as const
    ).map(([name, options]) => [
      `--spring-${name}`,
      String(spring({ keyframes: [0, 1], ...options })),
    ]),
  );
}
