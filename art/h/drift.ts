/**
 * Something wide that drifts sideways by itself, and that a finger can hold, pull and throw.
 *
 * Only while the finger moves does a script place it. Let go, its whole way back to its own pace is known at once (a speed that fades like a scroll view's), so the compositor runs it.
 */
import { reduced } from "../../lab/page.ts";

/** How fast a throw fades: a scroll view on iOS loses this share of its speed, e^-2 a second. */
const FADE = 2;
const FASTEST = 2800;

export class Drift {
  readonly #track: HTMLElement;
  readonly #pace: number;
  #length = 0;
  #x = 0;
  #animation: Animation | null = null;
  /** Where it is and how fast, `t` seconds into what it does now. */
  #at: (t: number) => [x: number, v: number] = () => [this.#x, 0];

  /** `track` holds its content three times over. `pace` is in px/s, below 0 to the left. */
  constructor(track: HTMLElement, pace: number) {
    this.#track = track;
    this.#pace = pace;
  }
  measure() {
    const [x] = this.now();
    this.#length = this.#track.scrollWidth / 3;
    this.#stop(x);
  }
  now(): [x: number, v: number] {
    return this.#at(Number(this.#animation?.currentTime ?? 0) / 1000);
  }
  /** The same picture, moved by whole lengths so that there is as much of it on either side. */
  #middle(x: number, from: number) {
    const l = this.#length || 1;
    return from + ((((x - from) % l) + l) % l);
  }
  #stop(x: number) {
    this.#animation?.cancel();
    this.#animation = null;
    this.#x = x;
    this.#at = () => [x, 0];
    this.#track.style.transform = `translate3d(${x}px, 0, 0)`;
  }
  place(x: number) {
    this.#stop(this.#middle(x, -1.5 * this.#length));
  }
  /** Goes on from here at speed `v`, and fades to `goal`. */
  coast(v = this.now()[1], goal = this.#pace, fade = FADE) {
    const [now] = this.now();
    const x0 = this.#middle(now, -1.5 * this.#length);
    if (reduced()) return this.#stop(x0);
    const over = Math.max(-FASTEST, Math.min(FASTEST, v)) - goal;
    const at = (t: number): [number, number] => {
      const e = Math.exp(-fade * t);
      return [x0 + goal * t + (over / fade) * (1 - e), goal + over * e];
    };
    const seconds = Math.max(
      0.2,
      Math.log(Math.max(2, Math.abs(over)) / 0.5) / fade,
    );
    const frames = Math.ceil(seconds * 40);
    this.#stop(x0);
    this.#at = at;
    this.#animation = this.#track.animate(
      Array.from({ length: frames + 1 }, (_, i) => ({
        transform: `translate3d(${at((i / frames) * seconds)[0]}px, 0, 0)`,
      })),
      { duration: seconds * 1000, fill: "forwards" },
    );
    this.#animation.onfinish = () => this.#keep(at(seconds)[0], goal);
  }
  /** Its own pace, for ever. */
  #keep(x: number, pace: number) {
    const from = this.#middle(x, pace < 0 ? -this.#length : -2 * this.#length);
    this.#stop(from);
    if (!pace) return;
    const to = from + Math.sign(pace) * this.#length;
    const seconds = this.#length / Math.abs(pace);
    this.#at = (t) => [from + pace * (t % seconds), pace];
    this.#animation = this.#track.animate(
      [
        { transform: `translate3d(${from}px, 0, 0)` },
        { transform: `translate3d(${to}px, 0, 0)` },
      ],
      { duration: seconds * 1000, iterations: Number.POSITIVE_INFINITY },
    );
  }
  /** Stands where it is. */
  still() {
    this.place(this.now()[0]);
  }
  hold() {
    this.coast(this.now()[1], 0, 12);
  }
}

/** What a finger can take hold of. */
export interface Handle {
  now(): [x: number, v: number];
  hold(): void;
  place(x: number): void;
  coast(v?: number): void;
}
/** Gives a finger or a mouse the drifting things inside `area`. */
export function handle(
  area: HTMLElement,
  of: (target: Element) => Handle | null,
) {
  let held: {
    drift: Handle;
    id: number;
    x: number;
    from: number;
    moving: boolean;
    samples: [t: number, x: number][];
  } | null = null;
  let dragged = false;
  area.addEventListener("pointerdown", (e) => {
    const drift = e.isPrimary && of(e.target as Element);
    dragged = false;
    if (!drift || e.button > 0) return;
    held = {
      drift,
      id: e.pointerId,
      x: e.clientX,
      from: 0,
      moving: false,
      samples: [],
    };
    drift.hold();
  });
  addEventListener("pointermove", (e) => {
    if (!held || e.pointerId !== held.id) return;
    if (!held.moving) {
      if (Math.abs(e.clientX - held.x) < 8) return;
      held.moving = true;
      // From here on it is under the finger; the few pixels that told a pull from a tap are not made up for.
      held.x = e.clientX;
      held.from = held.drift.now()[0];
      return;
    }
    held.drift.place(held.from + e.clientX - held.x);
    held.samples.push([e.timeStamp, e.clientX]);
    while (e.timeStamp - (held.samples[0]?.[0] ?? 0) > 90) held.samples.shift();
  });
  const end = (e: PointerEvent) => {
    if (!held || e.pointerId !== held.id) return;
    const { drift, moving, samples } = held;
    held = null;
    dragged = moving;
    setTimeout(() => {
      dragged = false;
    });
    const [t0, x0] = samples[0] ?? [0, 0];
    const [t1, x1] = samples.at(-1) ?? [0, 0];
    const thrown = t1 - t0 > 8 && e.timeStamp - t1 < 60;
    drift.coast(thrown ? ((x1 - x0) / (t1 - t0)) * 1000 : undefined);
  };
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
  area.addEventListener("dragstart", (e) => e.preventDefault());
  // A pull is not a tap.
  area.addEventListener(
    "click",
    (e) => {
      if (!dragged) return;
      dragged = false;
      e.preventDefault();
      e.stopPropagation();
    },
    { capture: true },
  );
}
