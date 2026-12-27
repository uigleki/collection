/**
 * One thing that moves sideways: by itself, under a finger, thrown, or home.
 *
 * Whatever it does now can end at any moment, and what follows goes on from the same place at the same speed.
 * Except under a finger its whole way is known beforehand, so the compositor runs it.
 */
import { reduced } from "../../lab/page.ts";
import { offsetAt, type Spring } from "../../lab/spring.ts";

/** A throw loses this share of its speed, e^-2 a second, as in a scroll view. */
const FADE = 2;
const FASTEST = 2800;

type Way = (t: number) => [x: number, v: number];

export class Glide {
  readonly #el: HTMLElement;
  #way: Way = () => [0, 0];
  #animation: Animation | null = null;

  constructor(el: HTMLElement) {
    this.#el = el;
  }
  now(): [x: number, v: number] {
    return this.#way(Number(this.#animation?.currentTime ?? 0) / 1000);
  }
  place(x: number) {
    this.#animation?.cancel();
    this.#animation = null;
    this.#way = () => [x, 0];
    this.#el.style.transform = x ? `translate3d(${x}px, 0, 0)` : "";
  }
  still() {
    this.place(this.now()[0]);
  }
  #run(way: Way, seconds: number, then: () => void) {
    this.place(way(0)[0]);
    this.#way = way;
    const count = Math.ceil(seconds * 40);
    const animation = this.#el.animate(
      Array.from({ length: count + 1 }, (_, i) => ({
        transform: `translate3d(${way((i / count) * seconds)[0]}px, 0, 0)`,
      })),
      { duration: seconds * 1000, fill: "forwards" },
    );
    this.#animation = animation;
    animation.onfinish = then;
  }
  /**
   * Goes on at speed `v` and fades to its own pace.
   * With `loop` it comes in again on one side once it has left on the other.
   */
  coast(
    pace: number,
    loop?: [from: number, to: number],
    v = this.now()[1],
    fade = FADE,
  ) {
    const [x0] = this.now();
    if (reduced()) return this.place(x0);
    const over = Math.max(-FASTEST, Math.min(FASTEST, v)) - pace;
    const way: Way = (t) => {
      const e = Math.exp(-fade * t);
      return [x0 + pace * t + (over / fade) * (1 - e), pace + over * e];
    };
    const seconds = Math.max(
      0.2,
      Math.log(Math.max(2, Math.abs(over)) / 0.5) / fade,
    );
    this.#run(way, seconds, () => this.#keep(way(seconds)[0], pace, loop));
  }
  #keep(x: number, pace: number, loop?: [from: number, to: number]) {
    this.place(x);
    if (!pace) return;
    // Without a loop: far enough that nobody waits for the end of it.
    const [from, to] = loop ?? [x, x + pace * 900];
    const all = (to - from) / pace;
    const past =
      (((x - from) / pace) % all) +
      (x - from < 0 !== pace < 0 && x !== from ? all : 0);
    this.#way = (t) => [from + pace * (t % all), pace];
    this.#animation = this.#el.animate(
      [from, to].map((at) => ({ transform: `translate3d(${at}px, 0, 0)` })),
      { duration: all * 1000, iterations: loop ? Number.POSITIVE_INFINITY : 1 },
    );
    this.#animation.currentTime = past * 1000;
  }
  hold() {
    this.coast(0, undefined, undefined, 12);
  }
  /** Goes to `to` on a spring that takes over the speed it has. */
  spring(to: number, rate: number, then?: () => void) {
    const [x, v] = this.now();
    const done = () => {
      this.place(to);
      then?.();
    };
    if (reduced() || (Math.abs(x - to) < 0.3 && Math.abs(v) < 3)) return done();
    const spring: Spring = { stiffness: rate * rate, damping: 2 * rate };
    const way: Way = (t) => {
      const [offset, speed] = offsetAt(spring, x - to, v, t);
      return [to + offset, speed];
    };
    let seconds = 0.2;
    while (
      seconds < 3 &&
      (Math.abs(way(seconds)[0] - to) > 0.3 || Math.abs(way(seconds)[1]) > 4)
    )
      seconds += 0.05;
    this.#run(way, seconds, done);
  }
}
