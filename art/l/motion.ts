/**
 * Several things that move as one. Their values run on springs whose whole way is known beforehand, so the browser's compositor moves them and no script has to keep up; and yet they can be turned round at any moment, at the speed they have.
 */
import { offsetAt, type Spring } from "../../lab/spring.ts";

/** A spring without bounce that seems to take this long. */
const spring = (seconds: number): Spring => {
  const rate = (2 * Math.PI) / seconds;
  return { stiffness: rate * rate, damping: 2 * rate };
};
/** Everything keeps one pace. What goes across is a little behind what goes up or down, and so a way is a slight bow. */
export const DOWN = spring(0.36);
export const ACROSS = spring(0.44);

/** How far a value still is from its target, and how fast it changes. */
export interface Value {
  left: number;
  speed: number;
  spring: Spring;
  /** So little is nothing. */
  rest: number;
}
export interface Part {
  el: HTMLElement;
  /** How it looks while the values are this far from their targets. */
  look(left: number[]): Keyframe;
}

const STEP = 1 / 60;

export class Motion {
  readonly #values: Value[];
  readonly #animations: Animation[];
  constructor(values: Value[], parts: Part[], done: () => void) {
    this.#values = values;
    const frames = [values.map(({ left }) => left)];
    for (let t = STEP; t < 2; t += STEP) {
      const now = this.#at(t);
      frames.push(now.map(({ left }) => left));
      if (now.every((v) => Math.abs(v.left) < v.rest)) break;
    }
    frames.push(values.map(() => 0));
    this.#animations = parts.map(({ el, look }) =>
      el.animate(frames.map(look), {
        duration: (frames.length - 1) * STEP * 1000,
        fill: "both",
      }),
    );
    const [first] = this.#animations;
    if (first)
      first.onfinish = () => {
        this.stop();
        done();
      };
  }
  #at(t: number): Value[] {
    return this.#values.map((v) => {
      const [left, speed] = offsetAt(v.spring, v.left, v.speed, t);
      return { ...v, left, speed };
    });
  }
  now() {
    return this.#at(Number(this.#animations[0]?.currentTime ?? 0) / 1000);
  }
  /** Everything is where the style sheet has it. */
  stop() {
    for (const a of this.#animations) {
      a.onfinish = null;
      a.cancel();
    }
  }
}
