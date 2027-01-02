/**
 * Something wide that drifts sideways by itself, and that a finger can hold, pull and throw.
 *
 * Only while the finger moves does a script place it. Let go, its whole way back to its own pace is known at once (a speed that fades like a scroll view's), so the compositor runs it.
 */
import { Trail } from "./throw.ts";

/** How fast a throw fades: a scroll view on iOS loses this share of its speed, e^-2 a second. */
const FADE = 2;
const FASTEST = 2800;
/** No throw carries it further than this, its own pace on the way included. */
const FAR = FASTEST / FADE + 100;

/** How often something so long has to stand in its track. Wherever it is, it must be able to go once round, or as far as a throw, without either end coming into sight. */
export const timesFor = (length: number, width: number) =>
  1 + Math.ceil((width + Math.max(length, FAR)) / length);

export class Drift {
  readonly #track: HTMLElement;
  readonly #pace: number;
  /** Its content once, and between which places the track fills the screen. */
  #length = 0;
  #least = 0;
  #most = 0;
  #paused = false;
  #resting = false;
  #animation: Animation | null = null;
  /** Where it is and how fast, `t` seconds into what it does now. */
  #at: (t: number) => [x: number, v: number] = () => [0, 0];

  /** `track` holds its content several times over. `pace` is in px/s, below 0 to the left. */
  constructor(track: HTMLElement, pace: number) {
    this.#track = track;
    this.#pace = pace;
  }
  /** `start`: where on the screen, which is so wide, the track begins. */
  measure(length: number, times: number, start: number, width: number) {
    const [x] = this.now();
    this.#length = length;
    this.#least = width - length * times - start;
    this.#most = -start;
    this.place(x);
  }
  now(): [x: number, v: number] {
    return this.#at(Number(this.#animation?.currentTime ?? 0) / 1000);
  }
  /** The same picture, moved by whole lengths where it has to be, so that the track fills the screen from here until it has gone `way`. */
  #fit(x: number, way = 0) {
    const l = this.#length || 1;
    const [low, high] = [Math.min(x, x + way), Math.max(x, x + way)];
    if (high > this.#most) return x - Math.ceil((high - this.#most) / l) * l;
    if (low < this.#least) return x + Math.ceil((this.#least - low) / l) * l;
    return x;
  }
  #stop(x: number) {
    this.#animation?.cancel();
    this.#animation = null;
    this.#at = () => [x, 0];
    this.#track.style.transform = `translate3d(${x}px, 0, 0)`;
  }
  place(x: number) {
    this.#stop(this.#fit(x));
  }
  /** Goes on from here at speed `v`, and fades to `goal`. */
  coast(
    v = this.now()[1],
    goal = this.#paused || this.#resting ? 0 : this.#pace,
    // It takes its time to stand, as the ground does.
    fade = this.#resting ? 1 : FADE,
  ) {
    const over = Math.max(-FASTEST, Math.min(FASTEST, v)) - goal;
    const seconds = Math.max(
      0.2,
      Math.log(Math.max(2, Math.abs(over)) / 0.5) / fade,
    );
    const gone = (t: number) =>
      goal * t + (over / fade) * (1 - Math.exp(-fade * t));
    const x0 = this.#fit(this.now()[0], gone(seconds));
    const at = (t: number): [number, number] => [
      x0 + gone(t),
      goal + over * Math.exp(-fade * t),
    ];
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
    if (!pace) return this.place(x);
    const round = Math.sign(pace) * this.#length;
    const from = this.#fit(x, round);
    this.#stop(from);
    const seconds = this.#length / Math.abs(pace);
    this.#at = (t) => [from + pace * (t % seconds), pace];
    this.#animation = this.#track.animate(
      [
        { transform: `translate3d(${from}px, 0, 0)` },
        { transform: `translate3d(${from + round}px, 0, 0)` },
      ],
      { duration: seconds * 1000, iterations: Number.POSITIVE_INFINITY },
    );
  }
  /** Paused, it moves only when a finger moves it. */
  pause(on: boolean) {
    this.#paused = on;
  }
  /** At rest, it has no pace of its own either, until it is over. */
  rest(on: boolean) {
    this.#resting = on;
  }
  /** Stands where it is. */
  still() {
    this.place(this.now()[0]);
  }
  hold() {
    this.coast(undefined, 0, 12);
  }
}

/** Gives a finger or a mouse the drifting things inside `area`. */
export function handle(
  area: HTMLElement,
  of: (target: Element) => Drift | undefined,
) {
  let held: {
    drift: Drift;
    id: number;
    x: number;
    from: number;
    moving: boolean;
    trail: Trail;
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
      trail: new Trail(),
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
    held.trail.add(e);
  });
  const end = (e: PointerEvent) => {
    if (!held || e.pointerId !== held.id) return;
    const { drift, moving, trail } = held;
    held = null;
    dragged = moving;
    setTimeout(() => {
      dragged = false;
    });
    drift.coast(trail.speed(e)[0] || undefined);
  };
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
  area.addEventListener("dragstart", (e) => e.preventDefault());
  // A pull is not a tap.
  area.addEventListener(
    "click",
    (e) => {
      if (!dragged || dragged) return;
      dragged = false;
      e.preventDefault();
      e.stopPropagation();
    },
    { capture: true },
  );
}
