/**
 * The covers' way: from the wall at the top into the queue at the edge of the screen, and from there, when the reader comes to a work, on a curve into its place. One at a time, and nobody else moves for it.
 *
 * What a cover is heading for depends only on what the reader sees. Getting there is its own affair: it never stops on the way because the scrolling stopped, and it turns round wherever it is.
 *
 * The wall and the places are parts of the page and scroll with it. The queue belongs to the screen. So a cover has two bodies, one in the page and one on the screen, and it always is the one its target belongs to: nothing has to be moved after the scrolling.
 */

import { Body, origin, type Pace, type Pose, spring, view } from "./body.ts";
import { Lane } from "./lane.ts";

export interface Shape {
  /** The wall: its lanes, and what is where in them. */
  lane(i: number): number;
  slot(i: number): number;
  lanes: { start: number; pace: number }[];
  pitch: number;
  gap: number;
  k: number;
  /** The queue: how many wait in it, where each stands on the screen, and what lies past its end. The first is the next. */
  queue: Pose[];
  /** A work is come to when its cover's top is this far down the screen. */
  line: number;
}
type Goal = "wall" | "queue" | "place";
interface Cover {
  i: number;
  el: HTMLElement;
  twin: HTMLElement;
  row: HTMLElement;
  body: Body;
  goal: Goal;
  on: boolean;
  /** Its place in the queue. */
  turn: number;
  rest: boolean;
  /** Which of the two bodies it is. */
  screen: boolean;
  round: number;
  px: number;
  py: number;
  w: number;
  h: number;
}

/** Into a place: down first, then in from the side. */
const IN: Pace = [spring(0.75), spring(0.5), spring(0.75), spring(0.6)];
/** The same curve, back: aside first, then up. */
const OUT: Pace = [spring(0.5), spring(0.75), spring(0.6), spring(0.7)];
/** One place on in the queue. */
const ON: Pace = [spring(0.7), spring(0.7), spring(0.7), spring(0.7)];

export class Covers {
  readonly #wall: HTMLElement;
  readonly #root: HTMLElement;
  readonly #screen: HTMLElement;
  readonly #shapeOf: () => Shape;
  #shape!: Shape;
  #lanes: Lane[] = [];
  #all: Cover[] = [];
  #left = 0;
  #time = 0;
  #top = 0;
  #bottom = 0;

  constructor(
    wall: HTMLElement,
    root: HTMLElement,
    screen: HTMLElement,
    shape: () => Shape,
  ) {
    this.#wall = wall;
    this.#root = root;
    this.#screen = screen;
    this.#shapeOf = shape;
  }
  measure() {
    const shape = this.#shapeOf();
    this.#shape = shape;
    const els = [...this.#root.querySelectorAll<HTMLElement>("[data-mover]")];
    this.#lanes = shape.lanes.map(
      ({ start, pace }, l) =>
        new Lane(
          this.#lanes[l]?.x ?? start,
          pace,
          shape.pitch * els.filter((_, i) => shape.lane(i) === l).length,
        ),
    );
    this.#left = 0;
    this.#top = origin(this.#wall)[1];
    this.#bottom = this.#top + this.#wall.offsetHeight;
    this.#all = els.map((el, i) => {
      const [px, py] = origin(el);
      const old = this.#all[i];
      return {
        i,
        el,
        twin: old?.twin ?? this.#twin(el),
        row: el.closest("li") ?? el,
        body: old?.body ?? new Body(),
        goal: old?.goal ?? "wall",
        on: old?.on ?? false,
        turn: 0,
        rest: true,
        screen: false,
        round: 0,
        px,
        py,
        w: el.offsetWidth,
        h: el.offsetHeight,
      };
    });
  }
  /** Its other body. It shows the same file, so that nothing has to be loaded or decoded when one becomes the other. */
  #twin(el: HTMLElement) {
    const twin = el.cloneNode(true) as HTMLElement;
    twin.removeAttribute("data-mover");
    for (const c of twin.querySelectorAll("[data-cover]"))
      c.removeAttribute("data-cover");
    for (const img of twin.querySelectorAll("img")) img.alt = "";
    this.#screen.append(twin);
    return twin;
  }

  // ---- where a cover belongs ------------------------------------------------------

  #inWall(c: Cover): [Pose, Lane] {
    const { lane, slot, pitch, gap, k } = this.#shape;
    const l = lane(c.i);
    const at = this.#lanes[l] as Lane;
    return [
      [
        this.#left + at.x + slot(c.i) * pitch,
        this.#top + l * (c.h * k + gap),
        k,
        0,
      ],
      at,
    ];
  }
  #out(c: Cover) {
    return c.w * this.#shape.k + 8;
  }
  /** Those who wait do not stand still: they float, each to its own time. */
  #inQueue(turn: number, i: number): Pose {
    const { queue } = this.#shape;
    const [x, y, s, r] = queue[
      Math.max(0, Math.min(turn, queue.length - 1))
    ] as Pose;
    const t = this.#time + i * 2.4;
    return [
      x + Math.sin(t * 0.7) * 2.5,
      y + Math.sin(t) * 6,
      s,
      r + Math.sin(t * 0.8 + 1) * 1.3,
    ];
  }
  /** Whom the reader has come to, and who waits where. */
  #assign() {
    const { line, queue } = this.#shape;
    const { y, speed } = view;
    // At speed the works to come set out before they can be seen, so that they are there when the page slows down.
    const ahead = Math.max(0, Math.min(speed, 9000) - 1200) * 0.3;
    let next = 0;
    for (const c of this.#all) {
      const top = c.py - y;
      c.on = top < line + ahead + (c.on ? 70 : 0);
      if (c.on) next = c.i + 1;
    }
    for (const c of this.#all) {
      const turn = c.i - next;
      let goal: Goal = c.on ? "place" : "wall";
      if (!c.on) {
        const spot = this.#inQueue(turn, c.i);
        // A place in the queue is free as soon as the wall has gone past it.
        const free = this.#bottom - y < spot[1] + (c.goal === "queue" ? 60 : 0);
        if (this.#bottom - y < 0 || (turn < queue.length - 1 && free))
          goal = "queue";
      }
      if (goal !== c.goal || (goal === "queue" && turn !== c.turn))
        this.#send(c, goal, turn);
    }
  }
  /** On the screen, wherever it belongs. */
  #seen([x, y, s]: Pose, c: Cover, screen: boolean) {
    const top = screen ? y : y - view.y;
    return (
      top < view.height + 10 &&
      top + c.h * s > -10 &&
      x < view.width + 10 &&
      x + c.w * s > -10
    );
  }
  #send(c: Cover, goal: Goal, turn: number) {
    const screen = goal === "queue";
    const { body } = c;
    const from = c.goal;
    c.goal = goal;
    c.turn = turn;
    if (c.rest && from === "wall") {
      const [at, lane] = this.#inWall(c);
      at[0] += c.round * lane.length;
      body.put(at, [lane.v, 0, 0, 0]);
    }
    if (screen !== c.screen) {
      // The same place and the same movement, as seen by the reader.
      const sign = screen ? -1 : 1;
      body.at[1] += sign * view.y;
      body.v[1] += sign * view.speed;
      c.screen = screen;
    }
    if (goal === "wall") {
      const [at, lane] = this.#inWall(c);
      c.round = lane.round(at[0], this.#out(c));
    }
    c.rest = false;
    // Nobody sees it go: it is there.
    if (
      !this.#seen(body.at, c, c.screen) &&
      !this.#seen(this.#target(c), c, c.screen)
    ) {
      this.#settle(c);
      return;
    }
    // Its way is a bow. What comes last sets out last: it goes on aiming at where it is and comes round a moment later. From the wall it first swings out to the side.
    const to = this.#target(c);
    // The page carries its place up while it is on its way, and would pull the bow straight.
    const dip =
      view.height * 0.24 + Math.max(0, Math.min(view.speed, 2500)) * 0.12;
    const late = (k: 0 | 1 | 2) => body.at[k] - to[k];
    body.aside =
      goal === "place"
        ? [
            from === "wall" ? view.width * 0.8 : late(0),
            from === "wall" ? 0 : dip,
            late(2),
            0,
          ]
        : from === "place"
          ? [0, late(1), 0, 0]
          : [0, 0, 0, 0];
  }
  #target(c: Cover): Pose {
    if (c.goal === "place") return [c.px, c.py, 1, 0];
    if (c.goal === "queue") return this.#inQueue(c.turn, c.i);
    const [at, lane] = this.#inWall(c);
    at[0] += c.round * lane.length;
    return at;
  }
  #settle(c: Cover) {
    c.rest = true;
    c.body.put(this.#target(c));
  }

  // ---- every frame ----------------------------------------------------------------

  /** True while something moves. */
  step(dt: number) {
    this.#time += dt;
    for (const lane of this.#lanes) lane.step(dt);
    this.#assign();
    let busy = false;
    for (const c of this.#all) {
      if (c.goal === "wall" && c.rest) {
        const [at, lane] = this.#inWall(c);
        c.round = lane.round(at[0], this.#out(c));
        at[0] += c.round * lane.length;
        c.body.put(at, [lane.v, 0, 0, 0]);
      } else if (c.goal === "queue" && c.rest) {
        c.body.put(this.#inQueue(c.turn, c.i));
        if (c.turn < this.#shape.queue.length - 1) busy = true;
      } else if (!c.rest) {
        busy = true;
        const drift: Pose =
          c.goal === "wall" ? [this.#inWall(c)[1].v, 0, 0, 0] : [0, 0, 0, 0];
        const pace = c.goal === "place" ? IN : c.on ? ON : OUT;
        if (c.body.step(this.#target(c), pace, dt, drift)) this.#settle(c);
      }
      this.#show(c);
    }
    return busy || this.wallSeen;
  }
  get wallSeen() {
    return this.#bottom > view.y - 20;
  }
  #show(c: Cover) {
    const [x, y, s, r] = c.body.at;
    const { el, twin, row } = c;
    row.toggleAttribute("data-on", c.on);
    el.style.visibility = c.screen ? "hidden" : "";
    const last = c.turn >= this.#shape.queue.length - 1;
    twin.style.visibility = c.screen && !(c.rest && last) ? "visible" : "";
    if (c.screen)
      twin.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${r.toFixed(3)}deg) scale(${s.toFixed(4)})`;
    else if (c.goal === "place" && c.rest) el.style.transform = "none";
    else
      el.style.transform = `translate3d(${(x - c.px).toFixed(2)}px, ${(y - c.py).toFixed(2)}px, 0) rotate(${r.toFixed(3)}deg) scale(${s.toFixed(4)})`;
    const z = c.rest ? "" : "120";
    if (el.style.zIndex !== z) el.style.zIndex = z;
  }

  // ---- coming and going -------------------------------------------------------------

  /** Everything is where it belongs, at once. */
  place() {
    this.#assign();
    for (const c of this.#all) {
      c.screen = c.goal === "queue";
      this.#settle(c);
      this.#show(c);
    }
  }
  handleAt(target: Element) {
    const el = target.closest<HTMLElement>("[data-mover]");
    const c = this.#all.find((one) => one.el === el);
    if (c?.goal !== "wall" || !c.rest) return null;
    return this.#lanes[this.#shape.lane(c.i)]?.handle ?? null;
  }
  /** The work whose card in the queue this is. */
  waiting(target: Element) {
    return this.#all.find((one) => one.twin.contains(target))?.el ?? null;
  }
  /** Where to scroll to so that a work is in the middle of the screen. */
  reveal(el: Element | null) {
    const c = this.#all.find((one) => el && one.el.contains(el));
    return c && Math.max(0, c.py - Math.max(24, (view.height - c.h) / 2.6));
  }
}
