/**
 * Things that drift in lanes, and are a list once the reader has passed one point of the page.
 *
 * The scroll only says which of the two it is. Everything else is each thing's own: it goes all the way to its place on a spring, starting from where it is and at the speed it has,
 * so the point can be crossed again at any moment and it turns round on its way without a stop.
 *
 * Positions are those of the document. The page scrolls as it always does, and what is in the air stays right on it.
 */
import { reduced } from "../../lab/page.ts";
import { offsetAt, type Spring } from "../../lab/spring.ts";

/** A spring without bounce that seems to take this long. */
const spring = (seconds: number): Spring => {
  const rate = (2 * Math.PI) / seconds;
  return { stiffness: rate * rate, damping: 2 * rate };
};

export interface Shape {
  /** Its lane, its place in the lane, and how far apart those places are. */
  lane(i: number): number;
  slot(i: number): number;
  pitch: number[];
  /** Where a lane begins, as an offset from the left edge of the screen. */
  start: number[];
  /** The top of every lane, from the top of the list. */
  top: number[];
  /** px/s */
  pace: number[];
  /** The size of a drifting thing, of its size in the list. */
  scale(i: number): number;
  /** Past this scroll position they are a list. */
  point: number;
  /** Seconds between one leaving and the next, and between one lane and the next. */
  stagger: [number, number];
  /** What goes with the things whose places are further down the page: they fall out of the screen, or fade where they are. */
  far: "fall" | "fade";
  /** Perceived seconds of a flight: across, down, and in size. */
  pacing: [number, number, number];
}

interface Lane {
  x: number;
  v: number;
  /** What its speed fades to, and how fast. */
  to: number;
  fade: number;
  length: number;
}
interface Thing {
  el: HTMLElement;
  i: number;
  /** Its place in the list. */
  px: number;
  py: number;
  w: number;
  h: number;
  x: number;
  y: number;
  s: number;
  v: [number, number, number];
  /** How much of it can be seen. */
  o: number;
  listed: boolean;
  /** When it follows the others, if it has not yet. */
  due: number;
  mode: "air" | "lane" | "list";
  /** While it is in the air its lane does not take it round. */
  turn: number;
}

const FASTEST = 3200;
/** The point is a band: a finger resting on it must not make up its mind over and over. */
const BAND = 14;

/** Where an element is in the document, whatever moves it at the moment. */
function origin(el: HTMLElement): [number, number] {
  let x = 0;
  let y = 0;
  for (
    let at: HTMLElement | null = el;
    at;
    at = at.offsetParent as HTMLElement | null
  ) {
    x += at.offsetLeft;
    y += at.offsetTop;
  }
  return [x, y];
}

export class Field {
  readonly #root: HTMLElement;
  readonly #shapeOf: () => Shape;
  #shape!: Shape;
  #things: Thing[] = [];
  #lanes: Lane[] = [];
  #listed = false;
  #active = false;
  #frame = 0;
  #last = 0;
  #springs: [Spring, Spring, Spring] = [spring(1), spring(1), spring(1)];
  #left = 0;
  #speed = 0;
  #y = 0;
  #height = 0;
  #at: [t: number, y: number] = [0, 0];
  #top = 0;
  #bottom = 0;

  constructor(root: HTMLElement, shape: () => Shape) {
    this.#root = root;
    this.#shapeOf = shape;
  }
  get listed() {
    return this.#listed;
  }
  get point() {
    return this.#shape.point;
  }
  measure() {
    this.#shape = this.#shapeOf();
    const { pitch, start, pace, pacing, lane, top } = this.#shape;
    this.#springs = [spring(pacing[0]), spring(pacing[1]), spring(pacing[2])];
    const els = [...this.#root.querySelectorAll<HTMLElement>("[data-mover]")];
    this.#lanes = pitch.map((p, l) => ({
      x: this.#lanes[l]?.x ?? start[l] ?? 0,
      v: pace[l] ?? 0,
      to: pace[l] ?? 0,
      fade: 2,
      length: p * els.filter((_, i) => lane(i) === l).length,
    }));
    this.#top = origin(this.#root)[1];
    this.#things = els.map((el, i) => {
      const [px, py] = origin(el);
      return {
        el,
        i,
        px,
        py,
        w: el.offsetWidth,
        h: el.offsetHeight,
        x: px,
        y: py,
        s: 1,
        v: [0, 0, 0],
        o: 1,
        listed: this.#listed,
        due: 0,
        mode: this.#listed ? "list" : "lane",
        turn: 0,
      };
    });
    const last = this.#things.at(-1);
    this.#bottom =
      this.#top +
      (top.at(-1) ?? 0) +
      (last ? last.h * this.#shape.scale(0) : 0);
  }

  // ---- where things belong ------------------------------------------------------

  /** Its place in its lane, on whichever round it is. */
  #inLane(t: Thing): [x: number, y: number, s: number, lane: Lane] {
    const { lane, slot, pitch, top, scale } = this.#shape;
    const l = lane(t.i);
    const at = this.#lanes[l] as Lane;
    return [
      this.#left + at.x + slot(t.i) * (pitch[l] ?? 0),
      this.#top + (top[l] ?? 0),
      scale(t.i),
      at,
    ];
  }
  #round(t: Thing, x: number, lane: Lane) {
    // A little further out than its own width, so that it always turns up out of sight.
    const from = -t.w * this.#shape.scale(t.i) - 8;
    return -Math.floor((x - from) / lane.length);
  }
  #show(t: Thing) {
    const { style } = t.el;
    if (t.mode !== "air") t.o = 1;
    const opacity = t.o < 0.985 ? t.o.toFixed(3) : "";
    if (style.opacity !== opacity) style.opacity = opacity;
    if (t.mode === "list") {
      style.transform = "none";
      return;
    }
    style.transform = `translate3d(${(t.x - t.px).toFixed(2)}px, ${(t.y - t.py).toFixed(2)}px, 0) scale(${t.s.toFixed(4)})`;
  }
  /** The page's scroll position and height, read once a frame: asked after something has moved, the browser would have to work it all out in between. */
  #look() {
    this.#y = scrollY;
    this.#height = innerHeight;
  }
  /** Below this nothing that flies down has to be shown on its way. */
  #floor() {
    return this.#y + this.#height;
  }

  // ---- every frame ----------------------------------------------------------------

  #step(now: number) {
    this.#look();
    const dt = Math.min(0.05, Math.max(0, (now - this.#last) / 1000));
    this.#last = now;
    for (const lane of this.#lanes) {
      const e = Math.exp(-lane.fade * dt);
      const over = lane.v - lane.to;
      lane.x += lane.to * dt + (over / lane.fade) * (1 - e);
      lane.v = lane.to + over * e;
    }
    const floor = this.#floor();
    let busy = false;
    for (const t of this.#things) {
      if (t.due && now >= t.due) this.#send(t);
      if (t.due) busy = true;
      if (t.mode === "list") continue;
      const [lx, ly, ls, lane] = this.#inLane(t);
      if (t.mode === "lane") {
        t.x = lx + this.#round(t, lx, lane) * lane.length;
        t.y = ly;
        t.s = ls;
        this.#show(t);
        continue;
      }
      busy = true;
      const inLane = lx + t.turn * lane.length;
      const { far } = this.#shape;
      const near = t.py < floor + 40;
      const target: [number, number, number, number] = !t.listed
        ? [inLane, ly, ls, lane.v]
        : near
          ? [t.px, t.py, 1, 0]
          : [inLane, far === "fade" ? ly : ly + this.#drop(floor), ls, lane.v];
      const seen = t.listed && !near && far === "fade" ? 0 : 1;
      t.o = seen + (t.o - seen) * Math.exp(-(seen ? 7 : 13) * dt);
      const next = [t.x, t.y, t.s] as [number, number, number];
      for (const k of [0, 1, 2] as const) {
        const drift = k === 0 ? target[3] : 0;
        const [offset, speed] = offsetAt(
          this.#springs[k],
          next[k] - (target[k] - drift * dt),
          t.v[k] - drift,
          dt,
        );
        next[k] = target[k] + offset;
        t.v[k] = speed + drift;
      }
      [t.x, t.y, t.s] = next;
      const there =
        t.o > 0.985 &&
        Math.abs(t.x - target[0]) < 0.25 &&
        Math.abs(t.y - target[1]) < 0.25 &&
        Math.abs(t.s - target[2]) < 0.0008 &&
        Math.abs(t.v[0] - target[3]) < 4 &&
        Math.abs(t.v[1]) < 4;
      const out =
        t.o < 0.02 || t.y > floor + 12 || t.y + t.h * t.s < this.#y - 12;
      const away = t.py > floor || t.py + t.h < this.#y;
      if (t.listed && (there || (out && away))) t.mode = "list";
      else if (!t.listed && there) t.mode = "lane";
      this.#show(t);
    }
    return busy;
  }
  /** What belongs further down the page than can be seen goes there in formation: straight down, out of the screen. */
  #drop(floor: number) {
    // Further than it has to go, so that it leaves without slowing down.
    return (floor - this.#top) * 1.35 + 60;
  }
  #seen() {
    return (
      this.#top < this.#y + this.#height * 1.1 && this.#bottom > this.#y - 40
    );
  }
  #run = () => {
    cancelAnimationFrame(this.#frame);
    if (!this.#active) return;
    this.#frame = requestAnimationFrame((now) => {
      const busy = this.#step(now);
      if (busy || (!this.#listed && this.#seen())) this.#run();
      else this.#frame = 0;
    });
  };
  #wake() {
    if (this.#frame || !this.#active || reduced()) return;
    this.#last = performance.now();
    this.#run();
  }

  // ---- the point ------------------------------------------------------------------

  #send(t: Thing) {
    t.due = 0;
    if (t.listed === this.#listed) return;
    t.listed = this.#listed;
    const [lx, ly, ls, lane] = this.#inLane(t);
    if (t.mode !== "air") t.turn = this.#round(t, lx, lane);
    if (t.mode === "lane") t.v = [lane.v, this.#pushed(), 0];
    if (t.mode === "list") {
      const floor = this.#floor();
      if (t.py < floor) {
        [t.x, t.y, t.s] = [t.px, t.py, 1];
        t.v = [0, this.#pushed(), 0];
      } else {
        // The rest comes back as it went.
        const { far } = this.#shape;
        [t.x, t.y, t.s] = [
          lx + t.turn * lane.length,
          far === "fade" ? ly : ly + this.#drop(floor),
          ls,
        ];
        t.v = [lane.v, 0, 0];
        if (far === "fade") t.o = 0;
      }
    }
    t.mode = "air";
  }
  #cross(listed: boolean) {
    this.#listed = listed;
    this.#root.toggleAttribute("data-listed", listed);
    if (reduced()) {
      this.place();
      this.#root.animate([{ opacity: 0 }, { opacity: 1 }], 350);
      return;
    }
    const now = performance.now();
    const floor = this.#floor();
    const [each, row] = this.#shape.stagger;
    const lanes = this.#lanes.length;
    let turn = 0;
    for (const t of this.#things) {
      if (t.listed === listed) {
        t.due = 0;
        continue;
      }
      // The ones the reader is about to read, in their order; the others by lanes, so that none runs into another.
      const l = this.#shape.lane(t.i);
      const after =
        t.py < floor + 40
          ? turn++ * each
          : (listed ? lanes - 1 - l : l) * row +
            this.#shape.slot(t.i) * 0.006 +
            // What fades in waits until what flies has passed.
            (!listed && this.#shape.far === "fade" ? 0.3 : 0);
      t.due = now + 1 + after * 1000;
    }
    this.#wake();
  }
  /** What the page's own speed gives to what leaves it, px/s: thrown past the point, things fly on with the throw. */
  #pushed() {
    return Math.max(-2600, Math.min(2600, this.#speed * 0.8));
  }
  scrolled() {
    this.#look();
    if (!this.#active) return;
    const now = performance.now();
    const dt = now - this.#at[0];
    if (dt > 4) {
      const v = dt > 100 ? 0 : ((this.#y - this.#at[1]) / dt) * 1000;
      this.#speed += (v - this.#speed) * 0.5;
      this.#at = [now, this.#y];
    }
    const { point } = this.#shape;
    if (!this.#listed && this.#y > point + BAND) this.#cross(true);
    else if (this.#listed && this.#y < point - BAND) this.#cross(false);
    if (!this.#listed && this.#seen()) this.#wake();
  }

  // ---- coming and going -------------------------------------------------------------

  /** Everything is where it belongs, at once. */
  place(y?: number) {
    this.#look();
    if (y !== undefined) {
      this.#listed = y > this.#shape.point;
      this.#root.toggleAttribute("data-listed", this.#listed);
    }
    for (const t of this.#things) {
      t.due = 0;
      t.listed = this.#listed;
      t.mode = this.#listed ? "list" : "lane";
      t.v = [0, 0, 0];
      if (!this.#listed) {
        const [lx, ly, ls, lane] = this.#inLane(t);
        t.x = lx + this.#round(t, lx, lane) * lane.length;
        t.y = ly;
        t.s = ls;
      }
      this.#show(t);
    }
  }
  start() {
    this.#active = true;
    this.scrolled();
    if (!this.#listed) this.#wake();
  }
  /** Everything stays where it is. */
  stop() {
    this.#active = false;
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
  }
  /** For a finger: the lane under it. */
  handleAt(target: Element) {
    if (this.#listed || !this.#active || reduced()) return null;
    const el = target.closest<HTMLElement>("[data-mover]");
    const t = this.#things.find((thing) => thing.el === el);
    if (t?.mode !== "lane") return null;
    const l = this.#shape.lane(t.i);
    const lane = this.#lanes[l] as Lane;
    const pace = this.#shape.pace[l] ?? 0;
    return {
      now: (): [number, number] => [lane.x, lane.v],
      hold() {
        lane.to = 0;
        lane.fade = 14;
      },
      place(x: number) {
        lane.x = x;
        lane.v = 0;
      },
      coast(v?: number) {
        if (v !== undefined) lane.v = Math.max(-FASTEST, Math.min(FASTEST, v));
        lane.to = pace;
        lane.fade = 2;
      },
    };
  }
  /** Where to scroll to so that a thing is in the middle of the screen, in the list. */
  reveal(el: Element | null) {
    const t = this.#things.find((thing) => el && thing.el.contains(el));
    if (!t) return undefined;
    return Math.max(
      this.#shape.point + BAND + 1,
      t.py - Math.max(24, (this.#height - t.h) / 2.4),
    );
  }
}
