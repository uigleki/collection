/**
 * From one work to the next, as if they lay side by side on one strip.
 *
 * The neighbor is already beside the current page while the finger drags, and every page on the strip moves by the same amount.
 * On release one spring takes over at the finger's speed.
 * The change of page itself (which page is in the document's flow, the address, the title) happens in one go at the release and moves nothing on the screen, so the strip can be caught, thrown on or turned around at any moment.
 */
import { Motion } from "./motion.ts";
import { scrollToPlace } from "./place.ts";
import { currentLayer, prepareCovers, reduced } from "./screen.ts";
import { project, Trail, throwSpring } from "./throw.ts";

type Side = 1 | -1;

const slideOf = (layer: HTMLElement) =>
  layer.querySelector<HTMLElement>("[data-slide]");
const linkOf = (layer: HTMLElement | null, side: Side) =>
  layer?.querySelector<HTMLAnchorElement>(`a[data-step="${side}"]`) ?? null;

/** Past its first or last page the strip follows the finger ever more slowly, as a native scroll view does. */
const rubberBand = (x: number, width: number) =>
  Math.sign(x) * (1 - 1 / ((Math.abs(x) * 0.55) / width + 1)) * width;

/** The browser's own swipe back starts at the edges. */
const EDGE = 20;

/** Where the works' pages come from, and what a change of page must tell the browser. */
interface Host {
  layerFor(path: string): HTMLElement | null;
  /** The page is the current one now; the two have already changed places. */
  arrived(layer: HTMLElement, url: string): void;
  /** The finger has been taken by something else. */
  taken(): boolean;
  /** The strip is being dragged this far towards a neighbor, 0 to 1. */
  dragged(towards: HTMLElement | null, progress: number): void;
}

/** Takes a page as it is after it was on the strip, and returns it to how it was. */
export function reset(layer: HTMLElement) {
  layer.style.cssText = "";
  layer.inert = false;
  delete layer.dataset.out;
  delete layer.dataset.still;
  const slide = slideOf(layer);
  if (slide) {
    for (const one of slide.getAnimations()) one.cancel();
    slide.style.cssText = "";
  }
  const cover = layer.querySelector<HTMLElement>("[data-sticky]");
  if (cover) cover.style.translate = "";
}

export function createPager({ layerFor, arrived, dragged, taken }: Host) {
  /** The pages on the strip, by their place relative to the current one. */
  const strip = new Map<HTMLElement, number>();
  let motion: Motion | null = null;
  /** The strip's offset while no spring moves it, px. */
  let rest = 0;

  const state = () => {
    const now = motion?.now()[0];
    return { x: now?.left ?? rest, v: now?.speed ?? 0 };
  };
  const stop = () => {
    rest = state().x;
    motion?.stop();
    motion = null;
  };
  function drop(layer: HTMLElement) {
    strip.delete(layer);
    layer.remove();
    reset(layer);
  }

  /** Puts the neighbor on that side beside the current page, if there is one. */
  function attach(side: Side): HTMLElement | null {
    for (const [layer, place] of strip) if (place === side) return layer;
    const current = currentLayer();
    const link = linkOf(current, side);
    const layer = link && layerFor(link.pathname);
    if (!current || !layer || layer.isConnected) return null;
    // It was there all along as far as the reader can tell, so nothing in it animates in.
    layer.dataset.still = "";
    layer.dataset.out = "";
    layer.inert = true;
    layer.style.cssText = "position:fixed;top:0;left:0;right:0";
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
      const slide = slideOf(layer);
      if (at !== 0 && Math.abs(left) >= innerWidth) drop(layer);
      else if (slide) {
        slide.style.willChange = "transform";
        slide.style.transform = `translateX(${left}px)`;
      }
    }
  }

  function finish() {
    stop();
    rest = 0;
    for (const [layer, at] of strip) {
      const slide = slideOf(layer);
      if (at !== 0) drop(layer);
      else if (slide) slide.style.cssText = "";
    }
    strip.clear();
  }

  function settle(speed: number) {
    const x = rest;
    place(x);
    if (reduced() || Math.abs(x) < 0.5) return finish();
    motion = new Motion(
      [{ left: x, speed, spring: throwSpring(x, speed), rest: 0.4 }],
      [...strip].flatMap(([layer, at]) => {
        const el = slideOf(layer);
        if (!el) return [];
        const look = ([left = 0]: number[]) => ({
          transform: `translateX(${left + at * innerWidth}px)`,
        });
        return [{ el, look }];
      }),
      finish,
    );
  }

  /** The current page leaves the flow where it is displayed, and `next` enters it where it is displayed. */
  function exchange(old: HTMLElement, next: HTMLElement) {
    const top = -Number.parseFloat(next.style.top) || 0;
    const sticky = old.querySelector<HTMLElement>("[data-sticky]");
    const before = sticky?.getBoundingClientRect().top ?? 0;
    old.dataset.out = "";
    old.dataset.still = "";
    old.style.cssText = `position:fixed;z-index:0;left:0;right:0;top:${-scrollY}px`;
    // Nothing sticks in a fixed page.
    if (sticky)
      sticky.style.translate = `0 ${before - sticky.getBoundingClientRect().top}px`;
    old.inert = true;
    delete next.dataset.out;
    next.inert = false;
    next.style.cssText = "position:relative;z-index:1";
    const cover = next.querySelector<HTMLElement>("[data-sticky]");
    if (cover) cover.style.translate = "";
    scrollToPlace(top);
  }

  /** Goes to the neighbor on that side. False if there is none. */
  function step(side: Side, speed = state().v): boolean {
    const old = currentLayer();
    const url = linkOf(old, side)?.href;
    stop();
    const next = attach(side);
    if (!old || !next || !url) {
      settle(speed);
      return false;
    }
    strip.set(old, 0);
    for (const [layer, at] of strip) strip.set(layer, at - side);
    rest += side * innerWidth;
    exchange(old, next);
    settle(speed);
    arrived(next, url);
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
    trail: Trail;
  } | null = null;

  function release(speed: number) {
    dragged(null, 0);
    // Where the finger was taking the strip, not only where it let go.
    const aim = rest + project(speed);
    const side: Side = aim < 0 ? 1 : -1;
    if (Math.abs(aim) > innerWidth / 2 && linkOf(currentLayer(), side))
      if (step(side, speed)) return;
    // Past the last page the strip yields to the finger, not to its speed.
    const outward = !linkOf(currentLayer(), rest < 0 ? 1 : -1);
    settle(outward && rest * speed > 0 ? 0 : speed);
  }
  function letGo() {
    if (!drag) return;
    const { locked, caught } = drag;
    drag = null;
    dragged(null, 0);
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
    const caught = motion !== null;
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
      trail: new Trail(),
    };
  });
  addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.locked) {
      if (taken()) return letGo();
      const dx = Math.abs(e.clientX - drag.x);
      if (dx < 10 || dx < Math.abs(e.clientY - drag.y)) return;
      drag.locked = true;
      // From here, so the page does not jump by the distance it took to tell a swipe from a scroll.
      drag.x = e.clientX;
    }
    const raw = drag.base + e.clientX - drag.x;
    const side: Side = raw < 0 ? 1 : -1;
    const next = attach(side);
    const open = next !== null || Math.abs(raw) > innerWidth;
    place(open ? raw : rubberBand(raw, innerWidth));
    dragged(next, Math.min(1, Math.abs(raw) / innerWidth));
    drag.trail.add(e);
  });
  addEventListener("pointerup", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { locked, trail } = drag;
    if (!locked) return letGo();
    drag = null;
    release(trail.speed(e)[0]);
  });
  addEventListener("pointercancel", (e) => {
    if (e.pointerId === drag?.id) letGo();
  });

  return {
    step,
    /** A finger or a spring moves the strip. */
    busy: () => drag?.locked === true || motion !== null,
    /** The strip's speed, for a cover that leaves it. */
    speed: () => state().v,
    /** The page changes to one that is not on the strip: the current page stays where it is as it fades, and the others go. */
    leave() {
      drag = null;
      const current = currentLayer();
      for (const [layer, at] of strip) if (at !== 0) drop(layer);
      strip.clear();
      stop();
      const slide = current && slideOf(current);
      if (slide && rest) slide.style.transform = `translateX(${rest}px)`;
      rest = 0;
    },
  };
}
