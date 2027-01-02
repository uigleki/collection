/** What a finger's speed means when it lets go. */
import type { Spring } from "./motion.ts";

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
