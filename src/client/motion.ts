/**
 * Everything that moves on the site moves on these springs.
 *
 * A spring's position has a closed form, so its whole way is known when it sets out: it is sampled into the keyframes of one Web Animation, which the browser's compositor runs and no script has to keep up with. The same formula gives the exact position and speed at any moment, so another spring can take over from an unfinished one without a jump.
 */

export interface Spring {
  stiffness: number;
  damping: number;
}

/** A spring that seems to take this long. Below 1, `damping` lets it swing past its place. */
export const spring = (seconds: number, damping = 1): Spring => {
  const rate = (2 * Math.PI) / seconds;
  return { stiffness: rate * rate, damping: 2 * rate * damping };
};

/** What goes across is a little behind what goes up or down, and so a way from the one place to the other is a slight bow. */
export const DOWN = spring(0.36);
export const ACROSS = spring(0.44);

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

/** How far a value still is from its target, and how fast it changes. */
export interface Value {
  left: number;
  speed?: number;
  spring: Spring;
  /** So little is nothing. */
  rest: number;
}
export interface Part {
  el: Element;
  /** How it looks while the values are this far from their targets. */
  look(left: number[]): Keyframe;
}

const STEP = 1 / 60;

/** Several values that move together, and all the elements that follow them. */
export class Motion {
  readonly #values: readonly Value[];
  readonly #animations: Animation[];

  constructor(
    values: readonly Value[],
    parts: readonly Part[],
    done?: () => void,
  ) {
    this.#values = values;
    const frames = [values.map(({ left }) => left)];
    for (let t = STEP; t < 2; t += STEP) {
      const now = this.#at(t);
      frames.push(now.map(({ left }) => left));
      const still = now.every(
        ({ left, speed, rest }) =>
          Math.abs(left) < rest && Math.abs(speed) < rest * 20,
      );
      if (still) break;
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
        done?.();
      };
  }
  #at(t: number) {
    return this.#values.map((v) => {
      const [left, speed] = offsetAt(v.spring, v.left, v.speed ?? 0, t);
      return { ...v, left, speed };
    });
  }
  /** Where the values are now, and how fast. */
  now() {
    return this.#at(Number(this.#animations[0]?.currentTime ?? 0) / 1000);
  }
  /** Everything is where the style sheet has it, at once. */
  stop() {
    for (const one of this.#animations) {
      one.onfinish = null;
      one.cancel();
    }
  }
}
