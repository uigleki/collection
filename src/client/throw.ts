/** What a finger's speed means when it lets go. */
import type { Spring } from "./motion.ts";

/** Zoomed in, a finger moves over the page and moves nothing on it. */
export const zoomed = () => (visualViewport?.scale ?? 1) > 1.01;

/** iOS slows a scroll by this rate every millisecond. */
const DECELERATION = 0.998;
/** How much further a scroll view would go if it were let go at this speed (px/s). */
export const project = (speed: number) =>
  ((speed / 1000) * DECELERATION) / (1 - DECELERATION);

/**
 * The spring that takes over from the finger.
 * A thrown page may swing past its place a little, because the gesture had momentum; one set moving by a tap or a key must not.
 * A fast throw over a short way gets a stiffer spring, so it keeps the finger's speed without swinging far.
 */
export function throwSpring(offset: number, speed: number): Spring {
  const thrown = Math.abs(speed) > 50;
  const needed = offset * speed < 0 ? Math.abs(speed / (offset || 1)) * 0.9 : 0;
  const rate = Math.min(Math.max(16, needed), 45);
  return { stiffness: rate * rate, damping: 2 * rate * (thrown ? 0.82 : 1) };
}

/** Where a finger was during its last tenth of a second. */
export class Trail {
  #points: [t: number, x: number, y: number][] = [];
  add({ timeStamp: t, clientX, clientY }: PointerEvent) {
    this.#points.push([t, clientX, clientY]);
    while (t - (this.#points[0]?.[0] ?? 0) > 100) this.#points.shift();
  }
  /** Its speed as it lifts, px/s. A finger that rested first throws nothing. */
  speed(lifted: PointerEvent): [x: number, y: number] {
    const [t0, x0, y0] = this.#points[0] ?? [0, 0, 0];
    const [t1, x1, y1] = this.#points.at(-1) ?? [0, 0, 0];
    if (
      lifted.type !== "pointerup" ||
      t1 - t0 <= 8 ||
      lifted.timeStamp - t1 >= 60
    )
      return [0, 0];
    const per = 1000 / (t1 - t0);
    return [(x1 - x0) * per, (y1 - y0) * per];
  }
}
