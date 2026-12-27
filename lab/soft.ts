/**
 * Page changes without a page load.
 *
 * Every page is an ordinary document with ordinary links.
 * Where the browser has the Navigation API, this script answers a navigation itself: it puts the new page beside the old one and animates between them, and the sky never stops.
 * Where it has not, or the pages are not downloaded yet, the browser loads the page as usual.
 */
import {
  currentLayer,
  followPage,
  prepareCovers,
  reduced,
  startShell,
  whenIdle,
} from "./shell.ts";
import { MOVE, PAGE_FADE, SpringRun } from "./spring.ts";

declare const __PAGES__: { home: string; works: string };

interface PageData {
  title: string;
  html: string;
}
const BASE = "/lab/";
const pages = new Map<string, PageData>();
/** Pages already shown, kept whole: going back needs no parsing and no image decoding. */
const layers = new Map<string, HTMLElement>();
const pathOf = (url: string | URL) => new URL(url).pathname;

const first = currentLayer();
if (first) layers.set(location.pathname, first);

const download = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) return;
  const all: Record<string, PageData> = await response.json();
  for (const [path, page] of Object.entries(all)) pages.set(BASE + path, page);
};

function layerFor(path: string): HTMLElement | null {
  const kept = layers.get(path);
  if (kept) return kept;
  const page = pages.get(path);
  if (!page) return null;
  const layer = document.createElement("div");
  layer.dataset.layer = "";
  layer.innerHTML = page.html;
  layers.set(path, layer);
  return layer;
}

// ---- covers ----------------------------------------------------------------

interface Flight {
  run: SpringRun;
  /** Its target box in the document, px. */
  width: number;
  height: number;
}
const flights = new Map<HTMLElement, Flight>();

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
  /** Velocities of the left edge, the top edge (px/s) and the width. */
  v: [number, number, number];
  src: string | undefined;
}

const onScreen = (r: DOMRect) =>
  r.width > 0 &&
  r.bottom > 0 &&
  r.top < innerHeight &&
  r.right > 0 &&
  r.left < innerWidth;

function coversOf(layer: HTMLElement) {
  const boxes = new Map<string, Box>();
  for (const el of layer.querySelectorAll<HTMLElement>("[data-cover]")) {
    const r = el.getBoundingClientRect();
    if (!onScreen(r)) continue;
    const flight = flights.get(el);
    const v = flight?.run.now().velocities ?? [0, 0, 0];
    const art = el.querySelector<HTMLImageElement>("[data-art]");
    boxes.set(el.dataset.cover ?? "", {
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
      v: [v[0] ?? 0, v[1] ?? 0, (v[2] ?? 0) * (flight?.width ?? 0)],
      src: art?.complete && art.naturalWidth ? art.currentSrc : undefined,
    });
  }
  return boxes;
}

function land(el: HTMLElement) {
  const flight = flights.get(el);
  if (!flight) return;
  flights.delete(el);
  flight.run.animation.cancel();
  if (el.matches(":popover-open")) el.hidePopover();
  el.removeAttribute("popover");
  el.style.cssText = "";
}

/** Moves a cover from where its other copy was to its own place, above both pages. */
function fly(el: HTMLElement, from: Box) {
  land(el);
  const to = el.parentElement?.getBoundingClientRect();
  if (!to || !onScreen(to)) return;
  const blur = el.querySelector<HTMLImageElement>("img:not([data-art])");
  const art = el.querySelector<HTMLImageElement>("[data-art]");
  // Until the larger file has loaded, the copy the reader was just looking at stands in for it.
  if (blur && from.src && art && !(art.complete && art.naturalWidth))
    blur.src = from.src;
  // The top layer is outside both pages' fades. Placed in the document, not the viewport, the cover scrolls with its page.
  el.popover = "manual";
  el.showPopover();
  Object.assign(el.style, {
    position: "absolute",
    inset: "auto",
    margin: "0",
    left: `${to.left + scrollX}px`,
    top: `${to.top + scrollY}px`,
    width: `${to.width}px`,
    height: `${to.height}px`,
    transformOrigin: "0 0",
  });
  const run = new SpringRun(
    el,
    MOVE,
    {
      offsets: [
        from.left - to.left,
        from.top - to.top,
        from.width / to.width - 1,
      ],
      velocities: [from.v[0], from.v[1], from.v[2] / to.width],
      rest: [0.3, 0.3, 0.001],
    },
    ([x = 0, y = 0, s = 0]) => ({
      transform: `translate3d(${x}px, ${y}px, 0) scale(${1 + s})`,
    }),
  );
  flights.set(el, { run, width: to.width, height: to.height });
  run.animation.onfinish = () => land(el);
}

// ---- pages -----------------------------------------------------------------

const fades = new WeakMap<HTMLElement, SpringRun>();
function fade(
  layer: HTMLElement,
  to: 0 | 1,
  start?: number,
  done?: () => void,
) {
  const before = fades.get(layer);
  const state = before?.now();
  const opacity = start ?? Number(getComputedStyle(layer).opacity);
  const velocity = start === undefined ? (state?.velocities[0] ?? 0) : 0;
  before?.animation.cancel();
  const run = new SpringRun(
    layer,
    PAGE_FADE,
    { offsets: [opacity - to], velocities: [velocity], rest: [0.004] },
    ([x = 0]) => ({ opacity: to + x }),
  );
  fades.set(layer, run);
  run.animation.onfinish = () => {
    run.animation.cancel();
    fades.delete(layer);
    done?.();
  };
}

const slides = new WeakMap<HTMLElement, SpringRun>();
const slideOf = (layer: HTMLElement) =>
  layer.querySelector<HTMLElement>("[data-slide]");
const shiftOf = (el: HTMLElement) =>
  new DOMMatrix(getComputedStyle(el).transform).m41;
function slide(el: HTMLElement, from: number, to: number, velocity: number) {
  slides.get(el)?.animation.cancel();
  el.style.transform = "";
  const run = new SpringRun(
    el,
    MOVE,
    { offsets: [from - to], velocities: [velocity], rest: [0.3] },
    ([x = 0]) => ({ transform: `translateX(${to + x}px)` }),
  );
  slides.set(el, run);
  // A transform left on the page would hold its fixed controls; only one resting off-center is kept, until its page is gone.
  if (to === 0)
    run.animation.onfinish = () => {
      run.animation.cancel();
      slides.delete(el);
    };
}

interface Info {
  step: 1 | -1;
  x?: number;
  velocity?: number;
}

/** Scroll positions by history entry: WebKit's own restoration leaves an intercepted Back at the top, and a reloaded page short of its place. */
const scrolls = new Map<string, number>();
const SCROLLS = "lab-scrolls";

/** For a page the browser loaded again: scrolls it to its place if the browser has not. */
function restoreScroll() {
  try {
    const saved: [string, number][] = JSON.parse(
      sessionStorage.getItem(SCROLLS) ?? "[]",
    );
    for (const [key, y] of saved) scrolls.set(key, y);
  } catch {}
  addEventListener("pagehide", () => {
    const key = navigation.currentEntry?.key;
    if (key) scrolls.set(key, scrollY);
    try {
      sessionStorage.setItem(SCROLLS, JSON.stringify([...scrolls].slice(-50)));
    } catch {}
  });
  const [visit] = performance.getEntriesByType("navigation");
  const key = navigation.currentEntry?.key;
  const y = key && scrolls.get(key);
  if (!y || (visit as PerformanceNavigationTiming)?.type === "navigate") return;
  const restore = () => {
    if (Math.abs(scrollY - y) > 2) scrollTo({ top: y, behavior: "instant" });
  };
  if (document.readyState === "complete") restore();
  else {
    let moved = false;
    for (const type of ["wheel", "touchstart", "keydown"])
      addEventListener(type, () => (moved = true), {
        once: true,
        passive: true,
      });
    restore();
    addEventListener(
      "load",
      () => moved || setTimeout(() => moved || restore()),
      {
        once: true,
      },
    );
  }
}

function show(
  path: string,
  event: NavigateEvent,
  info: Info | undefined,
  instant: boolean,
  leaving: string | undefined,
) {
  const old = currentLayer();
  const next = layerFor(path);
  if (!old || !next || old === next) return;
  const covers = coversOf(old);
  const y = scrollY;
  if (leaving) scrolls.set(leaving, y);
  const returning = next.isConnected;
  const still = instant || reduced();

  // The old page stays where it was displayed; from here on the new page alone sets the document's height and scroll position.
  old.dataset.out = "";
  // Making it inert restyles every element in it, so that waits until the new page has been painted; the new page lies over it anyway.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (old.dataset.out === "") old.inert = true;
    }),
  );
  Object.assign(old.style, {
    position: "fixed",
    zIndex: "0",
    left: "0",
    right: "0",
    top: `${-y}px`,
  });
  delete next.dataset.out;
  if (next.inert) next.inert = false;
  next.style.cssText = "position:relative;z-index:1";
  if (!returning) {
    old.after(next);
    prepareCovers(next);
  }
  for (const other of document.querySelectorAll<HTMLElement>("[data-layer]"))
    if (other !== old && other !== next) other.remove();
  event.scroll();
  if (event.navigationType === "traverse") {
    const saved = scrolls.get(event.destination.key);
    if (saved !== undefined) scrollTo({ top: saved, behavior: "instant" });
  }

  for (const el of next.querySelectorAll<HTMLElement>("[data-cover]"))
    el.style.visibility = "";
  for (const [slug, box] of covers) {
    const twin = next.querySelector<HTMLElement>(`[data-cover="${slug}"]`);
    if (!twin) continue;
    const own = old.querySelector<HTMLElement>(`[data-cover="${slug}"]`);
    if (own) {
      land(own);
      own.style.visibility = "hidden";
    }
    if (!still) fly(twin, box);
  }

  const remove = () => {
    old.remove();
    old.style.cssText = "";
    old.inert = false;
    delete old.dataset.out;
    const moved = slideOf(old);
    if (moved) slides.get(moved)?.animation.cancel();
    for (const el of old.querySelectorAll<HTMLElement>("[data-cover]")) {
      land(el);
      el.style.visibility = "";
    }
  };
  if (still) remove();
  else {
    fade(next, 1, returning ? undefined : 0);
    fade(old, 0, undefined, () => {
      if (old.dataset.out === "") remove();
    });
    const distance = innerWidth * 0.3;
    const [out, into] = [slideOf(old), slideOf(next)];
    if (info && out)
      slide(
        out,
        info.x ?? shiftOf(out),
        -info.step * distance,
        info.velocity ?? 0,
      );
    if (info && into)
      slide(into, returning ? shiftOf(into) : info.step * distance, 0, 0);
  }

  const page = pages.get(path);
  if (page) document.title = page.title;
  followPage(next);
  next.querySelector("h1")?.focus({ preventScroll: true });
}

function onNavigate(event: NavigateEvent) {
  const path = pathOf(event.destination.url);
  if (
    !event.canIntercept ||
    event.hashChange ||
    event.downloadRequest !== null ||
    event.formData ||
    path === location.pathname ||
    event.navigationType === "reload" ||
    !(layers.has(path) || pages.has(path))
  )
    return;
  const info = event.info as Info | undefined;
  // A phone's edge swipe has already been animated by the browser.
  const instant = event.hasUAVisualTransition;
  const leaving = navigation.currentEntry?.key;
  event.intercept({
    scroll: "manual",
    focusReset: "manual",
    handler: async () => show(path, event, info, instant, leaving),
  });
}

/** Previous and next replace the entry, so Back always returns to the collection. */
function step(link: HTMLAnchorElement, more: Partial<Info> = {}) {
  const info: Info = {
    step: link.dataset.step === "1" ? 1 : -1,
    ...more,
  };
  navigation.navigate(link.href, { history: "replace", info });
}

// ---- swiping between works -------------------------------------------------

function swipes() {
  let drag: {
    id: number;
    x: number;
    y: number;
    base: number;
    el: HTMLElement;
    locked: boolean;
    samples: [t: number, x: number][];
  } | null = null;
  const linkTo = (s: 1 | -1) =>
    currentLayer()?.querySelector<HTMLAnchorElement>(`a[data-step="${s}"]`);
  addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch" || !e.isPrimary) return;
    if ((visualViewport?.scale ?? 1) > 1.01) return;
    const layer = currentLayer();
    const el = layer && slideOf(layer);
    if (!el || !(e.target instanceof Node && layer.contains(e.target))) return;
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      base: shiftOf(el),
      el,
      locked: false,
      samples: [],
    };
  });
  addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.locked) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - drag.y))
        return;
      drag.locked = true;
      drag.x = e.clientX;
      drag.el.setPointerCapture(e.pointerId);
      slides.get(drag.el)?.animation.cancel();
      slides.delete(drag.el);
    }
    const raw = drag.base + e.clientX - drag.x;
    const x = linkTo(raw < 0 ? 1 : -1) ? raw : raw * 0.12;
    drag.el.style.transform = `translateX(${x}px)`;
    drag.samples.push([e.timeStamp, x]);
    if (drag.samples.length > 6) drag.samples.shift();
  });
  const end = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { el, locked, samples } = drag;
    drag = null;
    if (!locked) return;
    const [t0, x0] = samples[0] ?? [0, 0];
    const [t1, x1] = samples.at(-1) ?? [0, 0];
    const velocity =
      t1 > t0 && e.timeStamp - t1 < 80 ? ((x1 - x0) / (t1 - t0)) * 1000 : 0;
    const link = linkTo(x1 < 0 ? 1 : -1);
    const far = Math.abs(x1) > Math.min(100, innerWidth * 0.25);
    const flick = Math.abs(velocity) > 500 && Math.abs(x1) > 40;
    const same = Math.sign(velocity || x1) === Math.sign(x1);
    if (e.type === "pointerup" && link && (far || flick) && same)
      step(link, { x: x1, velocity });
    else slide(el, x1, 0, velocity);
  };
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
}

startShell();
if ("navigation" in window) {
  restoreScroll();
  navigation.addEventListener("navigate", onNavigate);
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
      return;
    const link = (e.target as Element).closest<HTMLAnchorElement>(
      "a[data-step]",
    );
    if (!link) return;
    e.preventDefault();
    step(link);
  });
  swipes();
  const saveData = (navigator as { connection?: { saveData?: boolean } })
    .connection?.saveData;
  if (!saveData)
    whenIdle(async () => {
      try {
        await download(__PAGES__.works);
        // Only its title: the page itself is kept.
        await download(__PAGES__.home);
        performance.mark("lab-pages");
        // Parsed ahead, one page at a time, so a tap only has to lay its page out.
        const paths = [...pages.keys()];
        const parse = () => {
          const path = paths.shift();
          if (!path) return;
          layerFor(path);
          whenIdle(parse);
        };
        parse();
      } catch {
        // Offline: links load their pages as usual.
      }
    });
}
