/**
 * Page changes without a page load.
 *
 * Every page is an ordinary document with ordinary links.
 * Where the browser has the Navigation API, this script answers a navigation itself: it puts the new page beside the old one and animates between them, and the sky never stops.
 * Where it has not, or the pages are not downloaded yet, the browser loads the page as usual.
 */

import { currentLayer, prepareCovers, reduced, whenIdle } from "./page.ts";
import { createPager } from "./pager.ts";
import { followPage, startShell } from "./shell.ts";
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
  layer.append(parse(path, page));
  layers.set(path, layer);
  return layer;
}
/** Pages parsed ahead. In a template no image loads until the page is used. */
const parsed = new Map<string, DocumentFragment>();
function parse(path: string, { html }: PageData): DocumentFragment {
  const ahead = parsed.get(path);
  if (ahead) return ahead;
  const template = document.createElement("template");
  template.innerHTML = html;
  parsed.set(path, template.content);
  return template.content;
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
    const v = flight?.run.now().velocities ?? [pager.velocity(), 0, 0];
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
  instant: boolean,
  leaving: string | undefined,
) {
  const old = currentLayer();
  const next = layerFor(path);
  if (!old || !next || old === next) return;
  const covers = coversOf(old);
  pager.leave();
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
  delete next.dataset.still;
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
    pager.reset(old);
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
  }

  setTitle(path);
  followPage(next);
  next.querySelector("h1")?.focus({ preventScroll: true });
  prepareNeighbors(next);
}

function setTitle(path: string) {
  const page = pages.get(path);
  if (page) document.title = page.title;
}

/** Loads the covers of the works on either side, so a swipe finds them there. */
function prepareNeighbors(layer: HTMLElement) {
  whenIdle(() => {
    for (const { pathname } of layer.querySelectorAll<HTMLAnchorElement>(
      "a[data-step]",
    ))
      layerFor(pathname)
        ?.querySelector<HTMLImageElement>("[data-art]")
        ?.decode()
        .catch(() => {});
  });
}

const pager = createPager({
  layerFor,
  arrived: followPage,
  // Previous and next replace the entry, so Back always returns to the collection.
  navigate(url) {
    navigation.navigate(url, { history: "replace", info: STEPPED });
    const layer = currentLayer();
    if (layer) prepareNeighbors(layer);
  },
});
/** Marks a navigation whose pages have already changed places. */
const STEPPED = "stepped";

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
  // A phone's edge swipe has already been animated by the browser.
  const instant = event.hasUAVisualTransition;
  const leaving = navigation.currentEntry?.key;
  event.intercept({
    scroll: "manual",
    focusReset: "manual",
    handler: async () => {
      if (event.info === STEPPED) setTitle(path);
      else show(path, event, instant, leaving);
    },
  });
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
    // With the neighbor not downloaded yet, the link loads it as usual.
    if (link && pager.step(link.dataset.step === "1" ? 1 : -1))
      e.preventDefault();
  });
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
        const waiting = [...pages];
        const next = () => {
          const page = waiting.shift();
          if (!page) return;
          if (!layers.has(page[0])) parse(...page);
          whenIdle(next);
        };
        next();
        const layer = currentLayer();
        if (layer) prepareNeighbors(layer);
      } catch {
        // Offline: links load their pages as usual.
      }
    });
}
