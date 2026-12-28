/**
 * A work pulled down goes back to where it came from.
 *
 * The cover is under the finger from the point where the finger took it, and the home page comes up behind it, with the cover's place under the cover. Let go, it is either thrown home or returns; on its way back it can be caught again.
 */
import {
  type Camera,
  cameraFor,
  coverIn,
  land,
  placeOf,
  sameWords,
  wordsOf,
} from "./flight.ts";
import { Motion, type Part } from "./motion.ts";
import { currentLayer, reduced } from "./screen.ts";
import { project, Trail, throwSpring } from "./throw.ts";

interface Host {
  /** The work that is shown, if one is. */
  slug(): string | undefined;
  /** Puts the home page under the current one, with this work in sight. */
  under(slug: string): HTMLElement | null;
  /** Takes the home page away again. */
  away(home: HTMLElement): void;
  /** Something else moves the page already. */
  busy(): boolean;
  back(): void;
}

/** What shares the way with the cover leaves early: the work's words are gone before the home page's are there. */
const wordsAt = (p: number) => Math.max(0, 1 - p * 4.5);
const homeAt = (p: number) => Math.max(0, p - 0.18) * 0.9;

export function createPull({ slug, under, away, busy, back }: Host) {
  let pull: {
    cover: HTMLElement;
    home: HTMLElement | null;
    camera: Camera | null;
    base: DOMRect;
    at: [x: number, y: number];
    speed: [x: number, y: number];
    /** What goes with the cover, and what fades. */
    words: HTMLElement | null;
    bodies: HTMLElement[];
    motion: Motion | null;
  } | null = null;

  function parts({
    cover,
    words,
    bodies,
    home,
    camera,
    base,
  }: NonNullable<typeof pull>): Part[] {
    const far = (y: number) => Math.min(1, Math.abs(y) / (innerHeight * 0.4));
    const along = ([x = 0, y = 0]: number[]) => ({
      transform: `translate3d(${x}px, ${y}px, 0)`,
    });
    return [
      { el: cover, look: along },
      ...(words ? [{ el: words, look: along }] : []),
      ...bodies.map((el) => ({
        el,
        look: ([, y = 0]: number[]) => ({ opacity: wordsAt(far(y)) }),
      })),
      ...(home
        ? [
            {
              el: home,
              look: ([, y = 0]: number[]) => ({ opacity: homeAt(far(y)) }),
            },
          ]
        : []),
      ...(camera
        ? [
            {
              el: camera.el,
              look: ([x = 0, y = 0]: number[]) => ({
                transform: camera.look(base.left + x, base.top + y, base.width),
              }),
            },
          ]
        : []),
    ];
  }
  function show() {
    if (!pull) return;
    for (const { el, look } of parts(pull))
      Object.assign((el as HTMLElement).style, look(pull.at));
  }
  function begin(): boolean {
    const layer = currentLayer();
    const of = slug();
    const cover = layer?.querySelector<HTMLElement>(
      "[data-slide] [data-cover]",
    );
    if (!layer || !cover || !of) return false;
    land(cover);
    const base = cover.getBoundingClientRect();
    const home = under(of);
    const twin = coverIn(home, of);
    const both = sameWords(cover, twin);
    if (twin) twin.style.visibility = "hidden";
    if (both) both.two.style.visibility = "hidden";
    pull = {
      cover,
      home,
      camera: twin && cameraFor(placeOf(twin)),
      base,
      at: [0, 0],
      speed: [0, 0],
      words: both?.one ?? null,
      bodies: [
        ...layer.querySelectorAll<HTMLElement>("[data-body]"),
        ...(both ? [] : [wordsOf(cover)]),
      ].filter((b) => b !== null),
      motion: null,
    };
    // What a finger moves must not be painted again for every frame.
    for (const { el, look } of parts(pull))
      (el as HTMLElement).style.willChange = Object.keys(look([0, 0])).join();
    return true;
  }
  /** The page is no longer held; what it showed stays until the change that follows takes it over. */
  function end() {
    pull?.motion?.stop();
    pull = null;
  }
  function settle() {
    if (!pull) return;
    const held = pull;
    const { at, speed, cover, home, words, bodies } = held;
    const done = () => {
      end();
      if (home?.dataset.out === "") away(home);
      for (const el of [cover, words, ...bodies]) if (el) el.style.cssText = "";
    };
    if (reduced()) return done();
    const spring = throwSpring(at[1], speed[1]);
    held.motion = new Motion(
      [0, 1].map((k) => ({
        left: at[k] ?? 0,
        speed: speed[k] ?? 0,
        spring,
        rest: 0.3,
      })),
      parts(held),
      done,
    );
  }

  // ---- the finger -------------------------------------------------------------

  let finger: {
    id: number;
    x: number;
    y: number;
    state: "undecided" | "ours" | "theirs";
    from: [x: number, y: number];
    trail: Trail;
  } | null = null;

  function release(speed: [x: number, y: number]) {
    if (!pull) return;
    pull.speed = speed;
    if (pull.at[1] + project(speed[1]) > innerHeight * 0.3) back();
    else settle();
  }
  /** A touch that begins to pull a page at its top down belongs to the pull, not to the browser's scroll or reload. */
  const claim = (e: TouchEvent) => {
    const t = e.touches[0];
    if (!finger || !t || e.touches.length !== 1 || !e.cancelable) return;
    const dy = t.clientY - finger.y;
    const dx = Math.abs(t.clientX - finger.x);
    if (
      finger.state === "ours" ||
      (finger.state === "undecided" && scrollY <= 0 && dy > 0 && dy > dx)
    )
      e.preventDefault();
  };
  addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch" || !e.isPrimary) {
      if (finger?.state === "ours") release([0, 0]);
      finger = null;
      return;
    }
    if (!slug() || (visualViewport?.scale ?? 1) > 1.01) return;
    finger = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      state: "undecided",
      from: [0, 0],
      trail: new Trail(),
    };
    // Caught on its way back.
    if (pull?.motion) {
      const [x, y] = pull.motion.now();
      pull.motion.stop();
      pull.motion = null;
      pull.at = [x?.left ?? 0, y?.left ?? 0];
      finger.from = pull.at;
      finger.state = "ours";
      show();
    }
  });
  addEventListener("pointermove", (e) => {
    if (!finger || e.pointerId !== finger.id || finger.state === "theirs")
      return;
    const dx = e.clientX - finger.x;
    const dy = e.clientY - finger.y;
    if (finger.state === "undecided") {
      if (Math.hypot(dx, dy) < 10) return;
      const ours = dy >= Math.abs(dx) && scrollY <= 0 && !busy() && begin();
      finger.state = ours ? "ours" : "theirs";
      finger.x = e.clientX;
      finger.y = e.clientY;
      return;
    }
    if (!pull) return;
    const y = finger.from[1] + dy;
    // Upwards there is nothing to reach.
    pull.at = [finger.from[0] + dx, y > 0 ? y : y * 0.25];
    finger.trail.add(e);
    show();
  });
  const lift = (e: PointerEvent) => {
    if (!finger || e.pointerId !== finger.id) return;
    const { state, trail } = finger;
    finger = null;
    if (state !== "ours") return;
    if (e.type === "pointercancel") settle();
    else release(trail.speed(e));
  };
  addEventListener("pointerup", lift);
  addEventListener("pointercancel", lift);

  return {
    /** The page has changed. While `claim` listens, the browser asks it before it scrolls, so it only does on a page that can be pulled. */
    arrived() {
      if (slug()) addEventListener("touchmove", claim, { passive: false });
      else removeEventListener("touchmove", claim);
    },
    end,
    speedOf: (cover: HTMLElement) =>
      pull?.cover === cover ? pull.speed : null,
    active: () => pull !== null,
    /** The home page that is seen under the pulled work. */
    home: () => pull?.home ?? null,
  };
}
