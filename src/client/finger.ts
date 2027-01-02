/**
 * Who gets the finger.
 *
 * Several things on a page can be moved by it. All of them are asked here, so only one ever has it, and none has to know of the others.
 */

/** A finger has gone this far before its way tells what it is for, px: until then it may be a tap. */
const SLOP = 10;

type Point = Pick<PointerEvent, "clientX" | "clientY">;
type Pair = [x: number, y: number];

/** Something a finger can move. */
export interface Grip {
  /** The way it can be moved. */
  readonly way: "across" | "down";
  /**
   * A finger or a mouse lands. "maybe": it is this one's if it goes this way.
   * What was moving stops under the finger, and then nothing else gets it: "caught" waits for its way too, "held" follows it at once.
   */
  lands(e: PointerEvent): "no" | "maybe" | "caught" | "held";
  /** The finger goes this way, and from now on it is this one's. False if it cannot be moved now. */
  takes(): boolean;
  /** The finger is this far from where it was taken, or from where it landed on what it holds. */
  moves(x: number, y: number): void;
  /** The finger is gone, px/s. Null if it never moved this, or was taken away. Called once for every landing but a "no". */
  ends(speed: Pair | null): void;
}

/** How far a way leads in a grip's direction, and how far past it. */
const along = ({ way }: Grip, x: number, y: number) =>
  way === "across" ? [Math.abs(x), Math.abs(y)] : [y, Math.abs(x)];

/** A finger, and not the mouse. Zoomed in, it moves over the page and moves nothing on it. */
export const isTouch = (e: PointerEvent) =>
  e.pointerType === "touch" && (visualViewport?.scale ?? 1) <= 1.01;

/** Where a finger was during its last tenth of a second. */
class Trail {
  #points: [t: number, x: number, y: number][] = [];
  add({ timeStamp: t, clientX, clientY }: PointerEvent) {
    this.#points.push([t, clientX, clientY]);
    while (t - (this.#points[0]?.[0] ?? 0) > 100) this.#points.shift();
  }
  /** Its speed as it lifts, px/s. A finger that rested first throws nothing. */
  speed(lifted: PointerEvent): Pair {
    const [t0, x0, y0] = this.#points[0] ?? [0, 0, 0];
    const [t1, x1, y1] = this.#points.at(-1) ?? [0, 0, 0];
    if (t1 - t0 <= 8 || lifted.timeStamp - t1 >= 60) return [0, 0];
    const per = 1000 / (t1 - t0);
    return [(x1 - x0) * per, (y1 - y0) * per];
  }
}

export class Finger {
  readonly #grips: Grip[] = [];
  #now: {
    id: number;
    /** What is measured from here. */
    x: number;
    y: number;
    /** Who may still get it, and who has it. */
    may: Grip[];
    has: Grip | null;
    /** It went a way, so it is no tap. */
    went: boolean;
    trail: Trail;
  } | null = null;

  /** Where two could take it, it goes to the one that was added first. */
  add(grip: Grip) {
    this.#grips.push(grip);
  }
  down(e: PointerEvent) {
    // A second finger zooms.
    this.#end(null);
    if (!e.isPrimary || e.button > 0) return;
    const may: Grip[] = [];
    let has: Grip | null = null;
    for (const grip of this.#grips) {
      const answer = grip.lands(e);
      if (answer === "no") continue;
      if (answer !== "maybe") for (const one of may.splice(0)) one.ends(null);
      may.push(grip);
      if (answer === "held") has = grip;
      if (answer !== "maybe") break;
    }
    this.#now = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      may,
      has,
      went: false,
      trail: new Trail(),
    };
  }
  move(e: PointerEvent) {
    const now = this.#now;
    if (e.pointerId !== now?.id) return;
    if (now.has) {
      now.trail.add(e);
      return now.has.moves(e.clientX - now.x, e.clientY - now.y);
    }
    for (const grip of now.may) {
      const [far = 0, aside = 0] = along(
        grip,
        e.clientX - now.x,
        e.clientY - now.y,
      );
      if (far < SLOP) continue;
      // Aside, a finger may be meant to scroll. A mouse never is.
      if (far < aside && e.pointerType !== "mouse") continue;
      now.may = now.may.filter((one) => one !== grip);
      if (!grip.takes()) {
        grip.ends(null);
        continue;
      }
      for (const one of now.may) one.ends(null);
      // From here, so that nothing jumps by the distance it took to tell.
      Object.assign(now, {
        x: e.clientX,
        y: e.clientY,
        may: [grip],
        has: grip,
        went: true,
      });
      now.trail.add(e);
      return;
    }
  }
  /** It lifts, or the browser takes it for itself. True if it went a way to move something: then it was no tap. */
  up(e: PointerEvent) {
    const now = this.#now;
    if (e.pointerId !== now?.id) return false;
    this.#end(e.type === "pointerup" ? now.trail.speed(e) : null);
    return now.has !== null;
  }
  #end(speed: Pair | null) {
    const now = this.#now;
    this.#now = null;
    for (const grip of now?.may ?? [])
      grip.ends(grip === now?.has ? speed : null);
  }
  /** It is this one's, or will be if it goes on to here. */
  leads(grip: Grip, { clientX, clientY }: Point) {
    const now = this.#now;
    if (!now?.may.includes(grip)) return false;
    const [far = 0, aside = 0] = along(grip, clientX - now.x, clientY - now.y);
    return now.has === grip || (far > 0 && far > aside);
  }
}

export const finger = new Finger();

/** From now on it hears of every finger on the page. */
export function listen() {
  addEventListener("pointerdown", (e) => finger.down(e));
  addEventListener("pointermove", (e) => finger.move(e));
  addEventListener("pointercancel", (e) => finger.up(e));
  addEventListener("pointerup", (e) => {
    if (!finger.up(e)) return;
    // The click that follows would press what was pulled.
    const over = new AbortController();
    const stop = (click: Event) => {
      click.preventDefault();
      click.stopPropagation();
    };
    addEventListener("click", stop, { capture: true, signal: over.signal });
    setTimeout(() => over.abort());
  });
}
