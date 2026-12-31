/**
 * What moves without being asked to comes to rest while nobody does anything, and goes on as soon as somebody does: a page left open must not use up the battery.
 */

import { paused } from "./screen.ts";

/** After this long, in ms. */
const WAIT = 20_000;

/** `rest` is told when it begins and when it is over. */
export function idle(rest: (on: boolean) => void) {
  let last = performance.now();
  let timer = 0;
  let resting = false;
  const look = () => {
    const left = last + WAIT - performance.now();
    timer = 0;
    if (left > 0) timer = window.setTimeout(look, left);
    // What the visitor has paused stands already.
    else if (!paused()) {
      resting = true;
      rest(true);
    }
  };
  const wake = () => {
    last = performance.now();
    if (resting) rest(false);
    resting = false;
    if (!timer) timer = window.setTimeout(look, WAIT);
  };
  // Before anything else hears of it: a finger that holds a row must find it awake.
  const first = { capture: true, passive: true };
  for (const type of [
    "pointerdown",
    "click",
    "wheel",
    "scroll",
    "keydown",
    "popstate",
  ])
    addEventListener(type, wake, first);
  let at = "";
  addEventListener(
    "pointermove",
    ({ screenX, screenY }) => {
      // Browsers also send it when the page moves under a pointer that rests.
      const now = `${screenX} ${screenY}`;
      if (now !== at) wake();
      at = now;
    },
    first,
  );
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) wake();
  });
  wake();
}
