/**
 * The covers' way: when the reader comes to a work, its cover leaves the wall at the top for its place. Once the wall is out of sight, those to come wait in a queue at the edge of the screen and set out from there. One at a time, and nobody else moves for it but the queue, which closes up.
 *
 * What a cover is heading for depends only on what the reader sees. Getting there is its own affair: it never stops on the way because the scrolling stopped, and it turns round wherever it is.
 *
 * The wall and the places are parts of the page and scroll with it. The queue belongs to the screen. So a cover has two bodies, one in the page and one on the screen, and it always is the one its target belongs to: nothing has to be moved after the scrolling.
 */

import { Body, origin, type Pose, view } from "./body.ts";
import { Lane } from "./lane.ts";

export interface Shape {
  /** The wall: its lanes, and what is where in them. */
  lane(i: number): number;
  slot(i: number): number;
  lanes: { start: number; pace: number }[];
  pitch: number;
  gap: number;
  k: number;
  /** The queue: where each stands on the screen, and what lies past its end. The first is the next. */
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
  words: HTMLElement | null;
  /** Where its words begin, if the cover comes across them. */
  over: number;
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

export class Covers {
  readonly #wall: HTMLElement;
  readonly #root: HTMLElement;
  readonly #screen: HTMLElement;
  readonly #shapeOf: () => Shape;
  #shape!: Shape;
  #lanes: Lane[] = [];
  #all: Cover[] = [];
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
    this.#top = origin(this.#wall)[1];
    this.#bottom = this.#top + this.#wall.offsetHeight;
    this.#all = els.map((el, i) => {
      const [px, py] = origin(el);
      const old = this.#all[i];
      const words =
        el.closest("li")?.querySelector<HTMLElement>("[data-words]") ?? null;
      return {
        i,
        el,
        twin: old?.twin ?? this.#twin(el),
        row: el.closest("li") ?? el,
        words,
        over: words && origin(words)[0] > px + 10 ? origin(words)[0] : 0,
        body: old?.body ?? new Body(),
        goal: old?.goal ?? "wall",
        on: old?.on ?? false,
        turn: old?.turn ?? 0,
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
    return [[at.x + slot(c.i) * pitch, this.#top + l * (c.h * k + gap), k], at];
  }
  #out(c: Cover) {
    return c.w * this.#shape.k + 8;
  }
  #inQueue(turn: number): Pose {
    const { queue } = this.#shape;
    return queue[Math.max(0, Math.min(turn, queue.length - 1))] as Pose;
  }
  /** Whom the reader has come to, and who waits where. */
  #assign() {
    const { line } = this.#shape;
    const { y, up, ahead, height } = view;
    let next = 0;
    for (const c of this.#all) {
      const top = c.py - y;
      // Who is in place and in sight stays, as long as the reader does not go back up.
      c.on = c.on
        ? top < height && (!up || top < line + ahead + 70)
        : top < line + ahead;
      if (c.on) next = c.i + 1;
    }
    for (const c of this.#all) {
      const turn = c.i - next;
      let goal: Goal = c.on ? "place" : "wall";
      if (!c.on) {
        if (this.#bottom < y) goal = "queue";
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
      body.put(at, [lane.v, 0, 0]);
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
    // Nobody sees it arrive, or nobody saw it wait: it is there.
    const seen = this.#seen(body.at, c, screen);
    const there = this.#seen(this.#target(c), c, screen);
    // The wall and the queue are never seen together: between them nobody travels, one fades.
    const swap = from !== "place" && goal !== "place" && from !== goal;
    if (swap && turn < this.#shape.queue.length - 1)
      c.twin.animate(
        [{ opacity: Number(!screen) }, { opacity: Number(screen) }].map(
          (frame) => ({ ...frame, visibility: "visible" }),
        ),
        200,
      );
    if (swap || (goal === "queue" ? view.rushing || !(seen || there) : !there))
      this.#settle(c);
  }
  #target(c: Cover): Pose {
    if (c.goal === "place") return [c.px, c.py, 1];
    if (c.goal === "queue") return this.#inQueue(c.turn);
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
    this.#assign();
    const seen = this.#bottom > view.y - 20;
    if (seen) for (const lane of this.#lanes) lane.step(dt);
    this.#screen.toggleAttribute("data-rushing", view.rushing);
    let busy = seen;
    for (const c of this.#all) {
      if (!c.rest) {
        busy = true;
        const drift = c.goal === "wall" ? this.#inWall(c)[1].v : 0;
        if (c.body.step(this.#target(c), dt, drift, c.goal === "queue"))
          this.#settle(c);
      } else if (c.goal === "wall") {
        const [at, lane] = this.#inWall(c);
        c.round = lane.round(at[0], this.#out(c));
        at[0] += c.round * lane.length;
        c.body.put(at, [lane.v, 0, 0]);
      }
      this.#show(c);
    }
    return busy;
  }
  #show(c: Cover) {
    const [x, y, s] = c.body.at;
    const { el, twin, row } = c;
    row.toggleAttribute("data-on", c.on);
    el.style.visibility = c.screen ? "hidden" : "";
    const last = c.turn >= this.#shape.queue.length - 1;
    twin.style.visibility = c.screen && !(c.rest && last) ? "visible" : "";
    if (c.screen)
      twin.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${s.toFixed(4)})`;
    else if (c.goal === "place" && c.rest) el.style.transform = "none";
    else
      el.style.transform = `translate3d(${(x - c.px).toFixed(2)}px, ${(y - c.py).toFixed(2)}px, 0) scale(${s.toFixed(4)})`;
    // It uncovers its name as it goes past.
    if (c.words && c.over) {
      const covered = x + (c.w * s) / 2 - c.over;
      const clip =
        c.goal === "place" && !c.rest && covered > 0
          ? `inset(-1rem -1rem -1rem ${covered.toFixed(1)}px)`
          : "";
      if (c.words.style.clipPath !== clip) c.words.style.clipPath = clip;
    }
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
  /** What the pointer is on does not drift away from it. */
  hold(target: Element | null) {
    const el = target?.closest<HTMLElement>("[data-mover]");
    const under = this.#all.find((one) => one.el === el && one.goal === "wall");
    for (const [l, lane] of this.#lanes.entries())
      if (under && this.#shape.lane(under.i) === l) lane.handle.hold();
      else lane.handle.coast();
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
