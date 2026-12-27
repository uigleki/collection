/**
 * Moving between works, as if they lay side by side on one strip.
 *
 * The neighbor is already beside the current page while the finger drags, and every page on the strip moves by the same amount.
 * On release one spring takes over at the finger's speed.
 * The change of page itself (which page is in the document's flow, the address, the title) happens in one go at the release and moves nothing on the screen, so the strip can be caught, thrown on or turned around at any moment.
 */
import { currentLayer, prepareCovers, reduced } from "./page.ts";
import { type Spring, SpringRun } from "./spring.ts";

type Side = 1 | -1;

const slideOf = (layer: HTMLElement) =>
  layer.querySelector<HTMLElement>("[data-slide]");
const linkOf = (layer: HTMLElement | null, side: Side) =>
  layer?.querySelector<HTMLAnchorElement>(`a[data-step="${side}"]`) ?? null;

/** The most by which the strip can be pulled past its first or last page grows ever more slowly, as in a native scroll view. */
const rubberBand = (x: number, width: number) =>
  Math.sign(x) * (1 - 1 / ((Math.abs(x) * 0.55) / width + 1)) * width;

/** Where a scroll view would come to rest if it were let go at this speed (px/s): iOS slows a scroll by this rate every millisecond. */
const DECELERATION = 0.998;
export const project = (velocity: number) =>
  ((velocity / 1000) * DECELERATION) / (1 - DECELERATION);

/**
 * The spring that takes over from the finger.
 * A thrown page may swing past its place a little, because the gesture had momentum; one set moving by a tap or a key must not.
 * A fast throw over a short way gets a stiffer spring, so it keeps the finger's speed without swinging far.
 */
export function throwSpring(offset: number, velocity: number): Spring {
  const thrown = Math.abs(velocity) > 50;
  const needed =
    offset * velocity < 0 ? Math.abs(velocity / (offset || 1)) * 0.9 : 0;
  const rate = Math.min(Math.max(16, needed), 45);
  return { stiffness: rate * rate, damping: 2 * rate * (thrown ? 0.82 : 1) };
}

/** Where the works' pages come from, and what a change of page must tell the browser. */
interface Host {
  layerFor(path: string): HTMLElement | null;
  /** Records the change; the pages have already changed places. */
  navigate(url: string): void;
  /** The page is now the current one. */
  arrived(layer: HTMLElement): void;
  /** The strip is being dragged this far towards a neighbor, 0 to 1. */
  dragged?(towards: HTMLElement | null, progress: number): void;
}

export function createPager({ layerFor, navigate, arrived, dragged }: Host) {
  /** The pages on the strip, by their place relative to the current one. */
  const strip = new Map<HTMLElement, number>();
  let run: SpringRun | null = null;
  /** The strip's offset while no spring moves it, px. */
  let rest = 0;

  const state = () => {
    const now = run?.now();
    return { x: now?.offsets[0] ?? rest, v: now?.velocities[0] ?? 0 };
  };
  const animations = new Set<Animation>();
  const stop = () => {
    rest = state().x;
    for (const animation of animations) animation.cancel();
    animations.clear();
    run = null;
  };

  /** Takes a page off the strip and out of the document, and returns it to how it was. */
  function drop(layer: HTMLElement) {
    strip.delete(layer);
    layer.remove();
    reset(layer);
  }
  function reset(layer: HTMLElement) {
    layer.style.cssText = "";
    layer.inert = false;
    delete layer.dataset.out;
    delete layer.dataset.still;
    const slide = slideOf(layer);
    if (slide) {
      for (const animation of slide.getAnimations()) animation.cancel();
      slide.style.cssText = "";
    }
    const cover = layer.querySelector<HTMLElement>("[data-sticky]");
    if (cover) cover.style.translate = "";
  }

  /** Puts the neighbor on that side beside the current page, if there is one and it is downloaded. */
  function attach(side: Side): HTMLElement | null {
    for (const [layer, place] of strip) if (place === side) return layer;
    const current = currentLayer();
    const link = linkOf(current, side);
    const layer = link && layerFor(link.pathname);
    if (!current || !layer || layer === current) return null;
    if (layer.isConnected) return null;
    // It was there all along as far as the reader can tell, so nothing in it animates in.
    layer.dataset.still = "";
    layer.dataset.out = "";
    layer.inert = true;
    Object.assign(layer.style, {
      position: "fixed",
      top: "0",
      left: "0",
      right: "0",
    });
    current.after(layer);
    prepareCovers(layer);
    strip.set(layer, side);
    return layer;
  }

  /** Shows the strip at an offset. */
  function place(x: number) {
    rest = x;
    const current = currentLayer();
    if (current) strip.set(current, 0);
    if (x) attach(x < 0 ? 1 : -1);
    for (const [layer, at] of strip) {
      const left = x + at * innerWidth;
      if (at !== 0 && Math.abs(left) >= innerWidth) drop(layer);
      else {
        const slide = slideOf(layer);
        if (slide) {
          slide.style.willChange = "transform";
          slide.style.transform = `translateX(${left}px)`;
        }
      }
    }
  }

  function finish() {
    stop();
    rest = 0;
    for (const [layer, at] of strip) {
      if (at !== 0) drop(layer);
      else {
        const slide = slideOf(layer);
        if (slide) slide.style.cssText = "";
      }
    }
    strip.clear();
  }

  function settle(velocity: number) {
    const x = rest;
    place(x);
    if (reduced() || Math.abs(x) < 0.5) return finish();
    const spring = throwSpring(x, velocity);
    for (const [layer, at] of strip) {
      const slide = slideOf(layer);
      if (!slide) continue;
      const moving = new SpringRun(
        slide,
        spring,
        { offsets: [x], velocities: [velocity], rest: [0.4] },
        ([offset = 0]) => ({
          transform: `translateX(${offset + at * innerWidth}px)`,
        }),
      );
      animations.add(moving.animation);
      if (at === 0) {
        run = moving;
        moving.animation.onfinish = finish;
      }
    }
  }

  /** The current page leaves the flow where it is displayed, and `next` enters it where it is displayed. */
  function exchange(old: HTMLElement, next: HTMLElement) {
    const top = -Number.parseFloat(next.style.top) || 0;
    const sticky = old.querySelector<HTMLElement>("[data-sticky]");
    const before = sticky?.getBoundingClientRect().top ?? 0;
    old.dataset.out = "";
    old.dataset.still = "";
    Object.assign(old.style, {
      position: "fixed",
      zIndex: "0",
      left: "0",
      right: "0",
      top: `${-scrollY}px`,
    });
    // Nothing sticks in a fixed page.
    if (sticky)
      sticky.style.translate = `0 ${before - sticky.getBoundingClientRect().top}px`;
    old.inert = true;
    delete next.dataset.out;
    next.inert = false;
    next.style.cssText = "position:relative;z-index:1";
    const cover = next.querySelector<HTMLElement>("[data-sticky]");
    if (cover) cover.style.translate = "";
    scrollTo({ top, behavior: "instant" });
  }

  /** Goes to the neighbor on that side. False if it is not there to go to. */
  function step(side: Side, velocity = state().v): boolean {
    const old = currentLayer();
    const url = linkOf(old, side)?.href;
    stop();
    const next = attach(side);
    if (!old || !next || !url) {
      settle(velocity);
      return false;
    }
    strip.set(old, 0);
    for (const [layer, at] of strip) strip.set(layer, at - side);
    rest += side * innerWidth;
    exchange(old, next);
    settle(velocity);
    navigate(url);
    arrived(next);
    next.querySelector("h1")?.focus({ preventScroll: true });
    return true;
  }

  // ---- the finger -------------------------------------------------------------

  let drag: {
    id: number;
    x: number;
    y: number;
    base: number;
    locked: boolean;
    caught: boolean;
    samples: [t: number, x: number][];
  } | null = null;
  /** The browser's own swipe back starts at the edges. */
  const EDGE = 20;

  function release(velocity: number) {
    dragged?.(null, 0);
    const width = innerWidth;
    // Where the finger was taking the strip, not only where it let go.
    const aim = rest + project(velocity);
    const side: Side = aim < 0 ? 1 : -1;
    if (Math.abs(aim) > width / 2 && linkOf(currentLayer(), side)) {
      if (step(side, velocity)) return;
    }
    // Past the last page the strip yields to the finger, not to its speed.
    const outward = !linkOf(currentLayer(), rest < 0 ? 1 : -1);
    settle(outward && rest * velocity > 0 ? 0 : velocity);
  }
  function letGo() {
    if (!drag) return;
    const { locked, caught } = drag;
    drag = null;
    dragged?.(null, 0);
    if (locked || caught) settle(0);
  }

  addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch") return;
    // A second finger zooms.
    if (!e.isPrimary) return letGo();
    const layer = currentLayer();
    if (!layer || !slideOf(layer) || (visualViewport?.scale ?? 1) > 1.01)
      return;
    if (e.clientX < EDGE || e.clientX > innerWidth - EDGE) return;
    // A moving strip stops under the finger.
    const caught = run !== null;
    if (caught) {
      stop();
      place(rest);
    }
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      base: rest,
      locked: false,
      caught,
      samples: [],
    };
  });
  addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.locked) {
      const dx = Math.abs(e.clientX - drag.x);
      if (dx < 10 || dx < Math.abs(e.clientY - drag.y)) return;
      drag.locked = true;
      // From here, so the page does not jump by the distance it took to tell a swipe from a scroll.
      drag.x = e.clientX;
    }
    const raw = drag.base + e.clientX - drag.x;
    const side: Side = raw < 0 ? 1 : -1;
    const open = attach(side) !== null || Math.abs(raw) > innerWidth;
    place(open ? raw : rubberBand(raw, innerWidth));
    dragged?.(attach(side), Math.min(1, Math.abs(raw) / innerWidth));
    drag.samples.push([e.timeStamp, e.clientX]);
    while (e.timeStamp - (drag.samples[0]?.[0] ?? 0) > 100)
      drag.samples.shift();
  });
  addEventListener("pointerup", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { locked, samples } = drag;
    if (!locked) return letGo();
    drag = null;
    const [t0, x0] = samples[0] ?? [0, 0];
    const [t1, x1] = samples.at(-1) ?? [0, 0];
    // A finger that rested before it lifted throws nothing.
    const thrown = t1 - t0 > 8 && e.timeStamp - t1 < 60;
    release(thrown ? ((x1 - x0) / (t1 - t0)) * 1000 : 0);
  });
  addEventListener("pointercancel", (e) => {
    if (e.pointerId === drag?.id) letGo();
  });

  return {
    step,
    /** The strip's speed, for a cover that leaves it. */
    velocity: () => state().v,
    /** The page changes to one that is not on the strip: the current page keeps moving as it fades, and the others go. */
    leave() {
      drag = null;
      const current = currentLayer();
      for (const [layer, at] of strip) if (at !== 0) drop(layer);
      strip.clear();
      const last = run;
      run = null;
      animations.clear();
      rest = 0;
      if (last && current)
        last.animation.onfinish = () => {
          last.animation.cancel();
          const slide = slideOf(current);
          if (slide) slide.style.cssText = "";
        };
    },
    reset,
  };
}
