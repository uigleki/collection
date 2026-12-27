/**
 * Springs that the compositor runs and that can still be interrupted.
 *
 * A spring's position has a closed form, so its whole path is sampled into the keyframes of one Web Animation, which no script has to drive.
 * The same formula gives the exact position and velocity at any moment, so a new spring can take over from an unfinished one without a jump.
 */
export interface Spring {
  stiffness: number;
  damping: number;
}
export const MOVE: Spring = { stiffness: 190, damping: 26 };
export const PAGE_FADE: Spring = { stiffness: 260, damping: 34 };

/** One value's offset from its target after `t` seconds, and its velocity. */
export function offsetAt(
  { stiffness: k, damping: c }: Spring,
  x0: number,
  v0: number,
  t: number,
): [offset: number, velocity: number] {
  const decay = c / 2;
  const d = decay * decay - k;
  const e = Math.exp(-decay * t);
  const b = v0 + decay * x0;
  if (d < 0) {
    const w = Math.sqrt(-d);
    const cos = Math.cos(w * t);
    const sin = Math.sin(w * t);
    const x = e * (x0 * cos + (b / w) * sin);
    return [x, -decay * x + e * (b * cos - x0 * w * sin)];
  }
  const w = Math.sqrt(d) || 1e-6;
  const cosh = Math.cosh(w * t);
  const sinh = Math.sinh(w * t);
  const x = e * (x0 * cosh + (b / w) * sinh);
  return [x, -decay * x + e * (b * cosh + x0 * w * sinh)];
}

/** Several values moving to 0 together: offsets, velocities, and how small an offset counts as arrived. */
export interface Move {
  offsets: number[];
  velocities: number[];
  rest: number[];
}

export class SpringRun {
  readonly animation: Animation;
  readonly #spring: Spring;
  readonly #move: Move;
  constructor(
    el: Element,
    spring: Spring,
    move: Move,
    frame: (values: number[]) => Keyframe,
  ) {
    this.#spring = spring;
    this.#move = move;
    const STEP = 1 / 60;
    let end = 0;
    const frames = [frame(move.offsets)];
    for (let t = STEP; t < 2; t += STEP) {
      const now = this.#at(t);
      frames.push(frame(now.offsets));
      end = t;
      if (
        now.offsets.every((x, i) => Math.abs(x) < (move.rest[i] ?? 0)) &&
        now.velocities.every((v, i) => Math.abs(v) < (move.rest[i] ?? 0) * 10)
      )
        break;
    }
    frames.push(frame(move.offsets.map(() => 0)));
    this.animation = el.animate(frames, {
      duration: (end + STEP) * 1000,
      fill: "both",
    });
  }
  #at(t: number) {
    const all = this.#move.offsets.map((x, i) =>
      offsetAt(this.#spring, x, this.#move.velocities[i] ?? 0, t),
    );
    return { offsets: all.map(([x]) => x), velocities: all.map(([, v]) => v) };
  }
  /** Where the values are now. */
  now() {
    return this.#at(Number(this.animation.currentTime ?? 0) / 1000);
  }
}
