/**
 * How one page becomes another.
 *
 * Every page is an ordinary document with ordinary links, and each document carries the others with it. Where the browser has the Navigation API, this script changes the page in place, at once; everywhere else, and until it has run, the browser loads the next page as usual.
 *
 * Motion follows Apple's "Designing Fluid Interfaces" (ADR 0004): a thing comes and goes along one path, it can be caught, thrown or turned round at any moment, and only a throw may swing past its place.
 */
import {
  boxOf,
  coverIn,
  fly,
  isHome,
  land,
  placeOf,
  wordsOf,
} from "./flight.ts";
import { Motion, spring } from "./motion.ts";
import { createPager, reset } from "./pager.ts";
import { createPull } from "./pull.ts";
import {
  currentLayer,
  origin,
  prepareCovers,
  reduced,
  whenIdle,
} from "./screen.ts";

export interface Hooks {
  /** A page is in the document; nothing has been measured. */
  attached(layer: HTMLElement): void;
  /** The page is shown at this place, before anything on it is measured. */
  shown(layer: HTMLElement, y: number): void;
  /** The page has become the current one. */
  arrived(layer: HTMLElement): void;
  /** The page is about to be taken out of the flow, still scrolled to where the reader left it. */
  leaving(layer: HTMLElement): void;
  /** Between works, while the finger drags: how far the next one has come, 0 to 1. */
  dragged(towards: HTMLElement | null, progress: number): void;
  /** Where the home page is scrolled to when it shows a work. */
  reveal(slug: string): number | undefined;
}

const FADE = spring(0.38);
/** Words that are done with leave at once, so that they never lie over the words that come. */
const LEAVE = spring(0.12);

const slugOf = (path: string) => path.match(/^\/works\/([^/]+)$/)?.[1];
/** Whether a cover's place is on the screen of a page scrolled to `y`, whatever moves the page at the moment. */
const inSight = (cover: HTMLElement, y: number) => {
  const place = placeOf(cover);
  const top = origin(place)[1] - y;
  return top + place.offsetHeight > 0 && top < innerHeight;
};
const pathOf = (url: string) => new URL(url).pathname;

export function start(hooks: Hooks) {
  /** The other pages, as they came with this one. */
  let others: Record<string, { title: string; html: string }> | undefined;
  const titles = new Map<string, string>([[location.pathname, document.title]]);
  /** Pages already made, kept whole. */
  const layers = new Map<string, HTMLElement>();
  let here = location.pathname;
  const first = currentLayer();
  if (first) layers.set(here, first);

  function layerFor(path: string): HTMLElement | null {
    const kept = layers.get(path);
    if (kept) return kept;
    if (!others) {
      const data = document.getElementById("pages")?.textContent;
      if (!data) return null;
      others = JSON.parse(data) as NonNullable<typeof others>;
    }
    const page = others[path];
    if (!page) return null;
    const layer = document.createElement("div");
    layer.dataset.layer = "";
    layer.innerHTML = page.html;
    layers.set(path, layer);
    titles.set(path, page.title);
    return layer;
  }

  // ---- pages come and go ----------------------------------------------------------

  const fades = new WeakMap<HTMLElement, Motion>();
  function fade(
    layer: HTMLElement,
    to: 0 | 1,
    pace = FADE,
    from?: number,
    done?: () => void,
  ) {
    const before = fades.get(layer);
    const speed = from === undefined ? (before?.now()[0]?.speed ?? 0) : 0;
    const opacity = from ?? Number(getComputedStyle(layer).opacity);
    before?.stop();
    layer.style.opacity = "";
    fades.set(
      layer,
      new Motion(
        [{ left: opacity - to, speed, spring: pace, rest: 0.004 }],
        [{ el: layer, look: ([x = 0]) => ({ opacity: to + x }) }],
        () => {
          fades.delete(layer);
          done?.();
        },
      ),
    );
  }

  /** Takes a page out of the document, and returns it to how it was. */
  function putAway(layer: HTMLElement) {
    layer.remove();
    fades.get(layer)?.stop();
    fades.delete(layer);
    reset(layer);
    for (const cover of layer.querySelectorAll<HTMLElement>("[data-cover]")) {
      land(cover);
      cover.style.cssText = "";
    }
    for (const el of layer.querySelectorAll<HTMLElement>(
      "[data-camera], [data-body], [data-words]",
    ))
      el.style.cssText = "";
  }

  const scrolls = new Map<string, number>();

  /** The page changes, here and now. The address follows. */
  function change(path: string, y: number, instant = false) {
    const old = currentLayer();
    const next = layerFor(path);
    if (!old || !next || old === next) return false;
    const still = instant || reduced();
    /** It was on its way out, and turns round. */
    const returning = next.isConnected;
    const slug = slugOf(path) ?? slugOf(here);
    const own = coverIn(old, slug);
    const box = own && boxOf(own, pull.speedOf(own) ?? [pager.speed(), 0]);
    // It may be on its way within its page, and small.
    const small = box && own && box.width < own.offsetWidth - 1;
    pager.leave();
    pull.end();
    here = path;
    hooks.leaving(old);

    old.dataset.out = "";
    // Making it inert restyles all of it, so that waits until the new page is painted; the new page lies over it.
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
      top: `${-scrollY}px`,
    });
    const shown = next.style.opacity;
    delete next.dataset.out;
    delete next.dataset.still;
    if (next.inert) next.inert = false;
    next.style.cssText = "position:relative;z-index:1";
    next.style.opacity = shown;
    if (!returning) {
      old.after(next);
      prepareCovers(next);
      hooks.attached(next);
    }
    for (const other of document.querySelectorAll<HTMLElement>("[data-layer]"))
      if (other !== old && other !== next) putAway(other);
    scrollTo({ top: y, behavior: "instant" });
    hooks.shown(next, y);

    for (const el of next.querySelectorAll<HTMLElement>(
      "[data-cover], [data-words]",
    ))
      el.style.visibility = "";
    const twin = coverIn(next, slug);
    // The reader may have gone on to a work that is elsewhere on the home page: it returns there.
    if (twin && slug && isHome(twin)) {
      const top = inSight(twin, scrollY) ? undefined : hooks.reveal(slug);
      if (top !== undefined) {
        scrollTo({ top, behavior: "instant" });
        hooks.shown(next, scrollY);
      }
    }
    if (box && own && twin) {
      land(own);
      own.style.transform = "";
      own.style.visibility = "hidden";
      const words = wordsOf(own);
      if (!still && fly(twin, box, own) && words)
        words.style.visibility = "hidden";
    }
    if (still) {
      putAway(old);
      next.style.opacity = "";
    } else {
      fade(next, 1, FADE, returning ? undefined : 0);
      // Where the page around a cover does not move with it, it makes room at once.
      const pace = small || !old.querySelector("[data-home]") ? LEAVE : FADE;
      fade(old, 0, pace, undefined, () => {
        if (old.dataset.out === "") putAway(old);
      });
    }
    finish(path, next, twin && isHome(twin) ? twin.closest("a") : null);
    return true;
  }
  /** `from`: the link in the list the reader comes back from, where the keyboard goes on. */
  function finish(path: string, layer: HTMLElement, from?: HTMLElement | null) {
    document.title = titles.get(path) ?? document.title;
    hooks.arrived(layer);
    pull.arrived();
    (from ?? layer.querySelector("h1"))?.focus({ preventScroll: true });
    // The neighbors are ready before a finger can pull one in.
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

  prepareCovers(document);
  if (first) {
    hooks.attached(first);
    hooks.arrived(first);
  }
  if (!("navigation" in window)) return;

  // ---- the address ----------------------------------------------------------------

  /** Marks a navigation whose page is already there. */
  const DONE = "done";
  const pager = createPager({
    layerFor,
    arrived(layer, url) {
      here = pathOf(url);
      navigation.navigate(url, { history: "replace", info: DONE });
      finish(here, layer);
    },
    dragged: hooks.dragged,
    taken: () => pull.active(),
  });
  const pull = createPull({
    slug: () => slugOf(here),
    busy: () => pager.busy(),
    back,
    away: putAway,
    under(slug) {
      const home = layerFor("/");
      const layer = currentLayer();
      if (!home || !layer) return null;
      if (!home.isConnected) {
        const index = navigation.currentEntry?.index ?? 0;
        const y = scrolls.get(navigation.entries()[index - 1]?.key ?? "") ?? 0;
        const show = (top: number) => {
          home.style.top = `${-top}px`;
          hooks.shown(home, top);
        };
        home.dataset.out = "";
        home.inert = true;
        home.style.cssText =
          "position:fixed;z-index:0;left:0;right:0;opacity:0";
        layer.before(home);
        prepareCovers(home);
        hooks.attached(home);
        show(y);
        const cell = coverIn(home, slug);
        if (cell && !inSight(cell, y)) show(hooks.reveal(slug) ?? y);
      }
      Object.assign(layer.style, { position: "relative", zIndex: "1" });
      return home;
    },
  });

  /** Whoever comes back to this page finds the same place on it. */
  function leave() {
    const key = navigation.currentEntry?.key;
    if (key) scrolls.set(key, scrollY);
  }
  /** Back to where the reader came from; opened directly, to the home page. */
  function back() {
    leave();
    const index = navigation.currentEntry?.index ?? 0;
    const before = navigation.entries()[index - 1];
    const home = before?.url && pathOf(before.url) === "/";
    // Under a pulled work the home page is on the screen already, and it may have moved to where the work belongs.
    const under = pull.home();
    const y = under?.isConnected
      ? -(Number.parseFloat(under.style.top) || 0)
      : (home && scrolls.get(before.key)) || 0;
    if (!change("/", y)) location.href = "/";
    // To a home page that was loaded for itself the browser would go by loading it again, where it was then.
    else if (home && before.sameDocument) navigation.back({ info: DONE });
    else navigation.navigate("/", { info: DONE });
  }
  function open(path: string) {
    leave();
    if (path === here || !layerFor(path)) return false;
    // The address first: the browser notes how far this page is scrolled as it leaves it, and Firefox goes back to that.
    navigation.navigate(path, { info: DONE });
    return change(path, 0);
  }

  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = (e.target as Element).closest<HTMLAnchorElement>("a");
    if (!link || link.origin !== location.origin) return;
    const { step } = link.dataset;
    if ("back" in link.dataset) {
      e.preventDefault();
      return back();
    }
    if (link.hash) return;
    if (step ? pager.step(step === "1" ? 1 : -1) : open(link.pathname))
      e.preventDefault();
  });
  navigation.addEventListener("navigate", (event) => {
    const path = pathOf(event.destination.url);
    if (
      !event.canIntercept ||
      event.hashChange ||
      event.downloadRequest !== null ||
      event.formData ||
      event.navigationType === "reload" ||
      !layerFor(path)
    )
      return;
    const leaving = navigation.currentEntry?.key;
    const top = scrollY;
    event.intercept({
      scroll: "manual",
      focusReset: "manual",
      handler: async () => {
        const noted = scrolls.get(event.destination.key) ?? 0;
        if (event.info !== DONE && path !== here) {
          if (leaving) scrolls.set(leaving, top);
          // A phone's edge swipe has already been animated by the browser.
          change(path, noted, event.hasUAVisualTransition);
        }
        if (event.navigationType !== "traverse") return;
        // Firefox may still go to the place it noted itself, though it is told not to. That can be where another page was scrolled to.
        const at = scrollY;
        await new Promise(requestAnimationFrame);
        if (path === here && scrollY !== at)
          scrollTo({ top: at, behavior: "instant" });
      },
    });
  });
  pull.arrived();
  // After a reload the reader still goes back to where they were.
  try {
    const kept: [string, number][] = JSON.parse(sessionStorage.scrolls ?? "[]");
    for (const [key, y] of kept) scrolls.set(key, y);
  } catch {
    // Storage may be forbidden.
  }
  addEventListener("pagehide", () => {
    try {
      sessionStorage.scrolls = JSON.stringify([...scrolls]);
    } catch {
      // Storage may be forbidden.
    }
  });
}
