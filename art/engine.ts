/**
 * What the three art directions share: how one page becomes another.
 *
 * Every page is an ordinary document with ordinary links; where the browser has the Navigation API, this script changes the page in place.
 * Motion follows Apple's "Designing Fluid Interfaces" (ADR 0005): a thing comes and goes along one path, it can be caught, thrown or turned around at any moment, it moves with the finger from the point where the finger took it, it lands where its momentum would take it, and only a throw may swing past its place.
 */
import { currentLayer, prepareCovers, reduced, whenIdle } from "../lab/page.ts";
import { createPager, project, throwSpring } from "../lab/pager.ts";
import { type Spring, SpringRun } from "../lab/spring.ts";

declare const __PAGES__: string;
declare const __BASE__: string;

interface PageData {
  title: string;
  html: string;
}

export interface Direction {
  /** Called when a page is put in the document, before anything is measured. `slug` is the work the reader comes from. */
  attached?(layer: HTMLElement, slug: string | undefined): void;
  /** Called when a page has become the current one. */
  arrived?(layer: HTMLElement): void;
  /** Between works, while the finger drags: how far the next one has come, 0 to 1. */
  dragged?(towards: HTMLElement | null, progress: number): void;
  /**
   * How a cover looks between its form on the home page (1) and on its work page (0).
   * `cut` is the part of the cover the home page hides at its top and at its bottom.
   */
  form?(home: number, cut: [top: number, bottom: number]): Keyframe;
  /** The home page moves with the cover as a camera would: the cover's cell stays under the cover. */
  camera?: boolean;
  /** Covers have one size everywhere: a pulled one does not shrink, and the words under it (`[data-words]`) go with it where both pages have them in the same place. */
  steady?: boolean;
  /** Called before a page is taken out of the document's flow, while it is still scrolled to where the reader left it. */
  leaving?(layer: HTMLElement): void;
  /** Called when a page is shown at a scroll position, before anything on it is measured. */
  shown?(layer: HTMLElement, y: number): void;
  /** The scroll position at which the home page shows a work. */
  reveal?(slug: string): number | undefined;
}

/** Nothing moves past its place by itself. */
const OPEN: Spring = { stiffness: 230, damping: 30.4 };
const FADE: Spring = { stiffness: 260, damping: 34 };
/** Words that are done with leave at once, so that they never lie over the words that come. */
const LEAVE: Spring = { stiffness: 3000, damping: 110 };

export const slugOf = (path: string) => path.match(/works\/([^/]+)$/)?.[1];
const pathOf = (url: string) => new URL(url).pathname;

export function start(direction: Direction) {
  const pages = new Map<string, PageData>();
  const parsed = new Map<string, DocumentFragment>();
  /** Pages already shown, kept whole. */
  const layers = new Map<string, HTMLElement>();
  let here = location.pathname;
  const first = currentLayer();
  if (first) layers.set(here, first);

  function parse(path: string, { html }: PageData): DocumentFragment {
    const ahead = parsed.get(path);
    if (ahead) return ahead;
    const template = document.createElement("template");
    template.innerHTML = html;
    parsed.set(path, template.content);
    return template.content;
  }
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

  // ---- covers in flight -----------------------------------------------------

  interface Flight {
    run: SpringRun;
    width: number;
    /** 1 on the home page, 0 on a work page. */
    target: number;
    cut: [number, number];
    camera: { el: HTMLElement; animation: Animation } | undefined;
    words: { el: HTMLElement; animation: Animation } | undefined;
  }
  const flights = new Map<HTMLElement, Flight>();

  interface Box {
    left: number;
    top: number;
    width: number;
    v: [x: number, y: number, width: number, form: number];
    home: number;
    cut: [number, number];
    src: string | undefined;
    /** Where the words under it are, if they can be seen. */
    words: DOMRect | undefined;
  }
  const onScreen = (r: DOMRect) =>
    r.width > 0 &&
    r.bottom > 0 &&
    r.top < innerHeight &&
    r.right > 0 &&
    r.left < innerWidth;
  const isHome = (el: HTMLElement) => (el.closest("[data-home]") ? 1 : 0);
  /** The part of a cover that its window on the home page hides. */
  function cutOf(el: HTMLElement): [number, number] {
    const view = el.closest("[data-window]")?.getBoundingClientRect();
    const box = el.parentElement?.getBoundingClientRect();
    if (!view || !box?.height) return [0, 0];
    return [
      Math.max(0, (view.top - box.top) / box.height),
      Math.max(0, (box.bottom - view.bottom) / box.height),
    ];
  }

  /** The cover last opened: a page may show a work more than once, and it returns to where it was taken from. */
  let taken: HTMLElement | null = null;
  function coverIn(layer: HTMLElement | null, slug: string | undefined) {
    if (!layer || !slug) return null;
    const all = [
      ...layer.querySelectorAll<HTMLElement>(`[data-cover="${slug}"]`),
    ];
    if (all.length < 2) return all[0] ?? null;
    const seen = all.filter((el) =>
      onScreen((el.parentElement ?? el).getBoundingClientRect()),
    );
    return (
      seen.find((el) => el === taken) ??
      seen.find((el) => !el.closest("[data-again]")) ??
      seen[0] ??
      all.find((el) => !el.closest("[data-again]")) ??
      null
    );
  }

  function boxOf(el: HTMLElement): Box | null {
    const r = el.getBoundingClientRect();
    if (!onScreen(r)) return null;
    const flight = flights.get(el);
    const now = flight?.run.now();
    const art = el.querySelector<HTMLImageElement>("[data-art]");
    const [vx, vy] = pull?.el === el ? pull.velocity : [pager.velocity(), 0];
    return {
      left: r.left,
      top: r.top,
      width: r.width,
      v: now
        ? [
            now.velocities[0] ?? 0,
            now.velocities[1] ?? 0,
            (now.velocities[2] ?? 0) * (flight?.width ?? 0),
            now.velocities[3] ?? 0,
          ]
        : [vx, vy, 0, 0],
      home: flight ? flight.target + (now?.offsets[3] ?? 0) : isHome(el),
      cut: flight?.cut ?? cutOf(el),
      src: art?.complete && art.naturalWidth ? art.currentSrc : undefined,
      words: seenWords(el)?.getBoundingClientRect(),
    };
  }

  function land(el: HTMLElement) {
    const flight = flights.get(el);
    if (!flight) return;
    flights.delete(el);
    flight.run.animation.cancel();
    if (flight.camera) {
      flight.camera.animation.cancel();
      flight.camera.el.style.cssText = "";
    }
    lower(el);
    if (flight.words) {
      flight.words.animation.cancel();
      lower(flight.words.el);
      flight.words.el.parentElement?.style.removeProperty("height");
    }
  }
  /** Above both pages, where it is. */
  function raise(el: HTMLElement, at: DOMRect) {
    el.popover = "manual";
    el.showPopover();
    Object.assign(el.style, {
      position: "absolute",
      inset: "auto",
      margin: "0",
      left: `${at.left + scrollX}px`,
      top: `${at.top + scrollY}px`,
      width: `${at.width}px`,
      height: `${at.height}px`,
      transformOrigin: "0 0",
    });
  }
  function lower(el: HTMLElement) {
    if (el.matches(":popover-open")) el.hidePopover();
    el.removeAttribute("popover");
    el.style.cssText = "";
  }
  const wordsOf = (cover: HTMLElement | null) =>
    cover?.closest("[data-with]")?.querySelector<HTMLElement>("[data-words]") ??
    null;
  const seenWords = (cover: HTMLElement | null) => {
    const words = direction.steady ? wordsOf(cover) : null;
    return words?.checkVisibility({ visibilityProperty: true }) ? words : null;
  };
  /** The words of two covers, if they stand in the same place under them. */
  function sameWords(a: HTMLElement | null, b: HTMLElement | null) {
    const [one, two] = [wordsOf(a), wordsOf(b)];
    if (!direction.steady || !a || !b || !one || !two) return null;
    const under = (cover: HTMLElement, words: HTMLElement) => {
      const c = (cover.parentElement ?? cover).getBoundingClientRect();
      const w = words.getBoundingClientRect();
      return [w.left - c.left, w.top - c.top, w.width];
    };
    const other = under(b, two);
    return under(a, one).every((v, i) => Math.abs(v - (other[i] ?? 0)) < 1.5)
      ? [one, two]
      : null;
  }

  /** The home page as a camera sees it while `cell` is where the cover is. */
  function cameraFor(cell: HTMLElement) {
    const camera = cell.closest<HTMLElement>("[data-camera]");
    if (!camera || !direction.camera) return null;
    for (const a of camera.getAnimations()) a.cancel();
    camera.style.transform = "";
    const c = camera.getBoundingClientRect();
    const r = cell.getBoundingClientRect();
    // Something shown smaller than it is grows on its own: the page around it stays.
    if (direction.steady && Math.abs(r.width - cell.offsetWidth) > 1)
      return null;
    return {
      camera,
      transform: (left: number, top: number, width: number) => {
        const k = width / r.width;
        return `translate3d(${left - c.left - (r.left - c.left) * k}px, ${top - c.top - (r.top - c.top) * k}px, 0) scale(${k})`;
      },
    };
  }

  /** Moves a cover from where its other copy was to its own place, above both pages. */
  function fly(el: HTMLElement, from: Box, twin: HTMLElement | null) {
    land(el);
    const parent = el.parentElement;
    const home = isHome(el);
    const cell = home ? parent : (twin?.parentElement ?? null);
    const view = cell && cameraFor(cell);
    const to = parent?.getBoundingClientRect();
    if (!to || !onScreen(to)) return;
    const blur = el.querySelector<HTMLImageElement>("img:not([data-art])");
    const art = el.querySelector<HTMLImageElement>("[data-art]");
    if (blur && from.src && art && !(art.complete && art.naturalWidth))
      blur.src = from.src;
    const cut = home ? cutOf(el) : from.cut;
    // Measured before the cover rises out of its place.
    const own = from.words && seenWords(el);
    const under = own?.getBoundingClientRect();
    // Only what is set the same can go from one place to the other.
    const words =
      under && Math.abs(under.width - (from.words?.width ?? 0)) < 1.5
        ? own
        : null;
    raise(el, to);
    const move = {
      offsets: [
        from.left - to.left,
        from.top - to.top,
        from.width / to.width - 1,
        from.home - home,
      ],
      velocities: [from.v[0], from.v[1], from.v[2] / to.width, from.v[3]],
      rest: [0.3, 0.3, 0.001, 0.004],
    };
    const thrown = Math.hypot(from.v[0], from.v[1]) > 300;
    const spring = thrown ? { ...OPEN, damping: OPEN.damping * 0.82 } : OPEN;
    const run = new SpringRun(
      el,
      spring,
      move,
      ([x = 0, y = 0, s = 0, h = 0]) => ({
        transform: `translate3d(${x}px, ${y}px, 0) scale(${1 + s})`,
        ...direction.form?.(Math.min(1, Math.max(0, home + h)), cut),
      }),
    );
    const camera =
      view &&
      new SpringRun(view.camera, spring, move, ([x = 0, y = 0, s = 0]) => ({
        transform: view.transform(to.left + x, to.top + y, to.width * (1 + s)),
      })).animation;
    if (words && under) {
      // What comes after them stays where it is.
      const place = words.parentElement;
      if (place) place.style.height = `${place.offsetHeight}px`;
      raise(words, under);
    }
    const follow =
      words &&
      under &&
      from.words &&
      new SpringRun(
        words,
        spring,
        {
          offsets: [from.words.left - under.left, from.words.top - under.top],
          velocities: [from.v[0], from.v[1]],
          rest: [0.3, 0.3],
        },
        ([x = 0, y = 0]) => ({
          transform: `translate3d(${x}px, ${y}px, 0)`,
        }),
      ).animation;
    flights.set(el, {
      run,
      width: to.width,
      target: home,
      cut,
      camera:
        view && camera ? { el: view.camera, animation: camera } : undefined,
      words: words && follow ? { el: words, animation: follow } : undefined,
    });
    run.animation.onfinish = () => land(el);
  }

  // ---- pages ----------------------------------------------------------------

  const fades = new WeakMap<HTMLElement, SpringRun>();
  function fade(
    layer: HTMLElement,
    to: 0 | 1,
    from?: number,
    done?: () => void,
    spring = FADE,
  ) {
    const before = fades.get(layer);
    const velocity =
      from === undefined ? (before?.now().velocities[0] ?? 0) : 0;
    const opacity = from ?? Number(getComputedStyle(layer).opacity);
    before?.animation.cancel();
    layer.style.opacity = "";
    const run = new SpringRun(
      layer,
      spring,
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

  function clean(layer: HTMLElement) {
    pager.reset(layer);
    fades.get(layer)?.animation.cancel();
    fades.delete(layer);
    for (const el of layer.querySelectorAll<HTMLElement>("[data-cover]")) {
      land(el);
      el.style.cssText = "";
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
    const from = slugOf(here);
    const still = instant || reduced();
    const returning = next.isConnected;
    const slug = slugOf(path) ?? from;
    const own = coverIn(old, slug);
    const box = own && boxOf(own);
    // Where a cover grows out of something small, the page around it does not move with it, and makes room at once.
    const small =
      direction.steady && box && own && box.width < own.offsetWidth - 1;
    if (own && isHome(own)) taken = own;
    pager.leave();
    endPull();
    here = path;
    if (!returning) direction.leaving?.(old);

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
      direction.attached?.(next, from);
    }
    for (const other of document.querySelectorAll<HTMLElement>("[data-layer]"))
      if (other !== old && other !== next) {
        other.remove();
        clean(other);
      }
    scrollTo({ top: y, behavior: "instant" });
    direction.shown?.(next, y);

    for (const el of next.querySelectorAll<HTMLElement>(
      "[data-cover], [data-words]",
    ))
      el.style.visibility = "";
    const twin = coverIn(next, slug);
    // The reader may have gone on to a work that is elsewhere on the home page: it returns there.
    const cell = twin?.parentElement?.getBoundingClientRect();
    if (box && twin && cell && isHome(twin) && !onScreen(cell)) {
      const top =
        (slug && direction.reveal?.(slug)) ??
        scrollY + cell.top + cell.height / 2 - innerHeight / 2;
      scrollTo({ top: Number(top), behavior: "instant" });
      direction.shown?.(next, scrollY);
    }
    if (box && twin) {
      if (own) {
        land(own);
        own.style.transform = "";
        own.style.visibility = "hidden";
      }
      if (!still) {
        fly(twin, box, own);
        const words = wordsOf(own);
        if (words && flights.get(twin)?.words)
          words.style.visibility = "hidden";
      }
    }
    const remove = () => {
      old.remove();
      clean(old);
    };
    if (still) {
      remove();
      next.style.opacity = "";
    } else {
      fade(next, 1, returning ? undefined : 0);
      fade(
        old,
        0,
        undefined,
        () => {
          if (old.dataset.out === "") remove();
        },
        (direction.camera && !old.querySelector("[data-home]")) || small
          ? LEAVE
          : FADE,
      );
    }
    finish(path, next);
    return true;
  }

  function finish(path: string, layer: HTMLElement) {
    const page = pages.get(path);
    if (page) document.title = page.title;
    direction.arrived?.(layer);
    layer.querySelector("h1")?.focus({ preventScroll: true });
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

  // ---- the address ----------------------------------------------------------

  /** Marks a navigation whose page is already there. */
  const DONE = "done";
  const pager = createPager({
    layerFor,
    arrived(layer) {
      for (const [path, l] of layers) if (l === layer) here = path;
      finish(here, layer);
    },
    navigate: (url) =>
      void navigation.navigate(url, { history: "replace", info: DONE }),
    ...(direction.dragged && { dragged: direction.dragged }),
  });

  /** Back to where the reader came from; opened directly, to the home page. */
  function back() {
    const index = navigation.currentEntry?.index ?? 0;
    const before = navigation.entries()[index - 1];
    const home = before?.url && pathOf(before.url) === __BASE__;
    if (!layers.has(__BASE__) && !pages.has(__BASE__)) {
      if (home) navigation.back();
      else location.href = __BASE__;
      return;
    }
    // Pulled down, the home page is already on the screen, and it may have moved to where the cover belongs.
    const shown = pull?.home?.isConnected
      ? -(Number.parseFloat(pull.home.style.top) || 0)
      : undefined;
    change(__BASE__, shown ?? ((home && scrolls.get(before.key)) || 0));
    if (home) navigation.back({ info: DONE });
    else navigation.navigate(__BASE__, { info: DONE });
  }
  function open(path: string) {
    const key = navigation.currentEntry?.key;
    if (key) scrolls.set(key, scrollY);
    if (path === here || !layerFor(path)) return false;
    // The address first: the browser notes how far this page is scrolled as it leaves it, and Firefox goes back to that.
    navigation.navigate(path, { info: DONE });
    return change(path, 0);
  }

  // ---- pulling a work back to where it came from ------------------------------

  let pull: {
    el: HTMLElement;
    layer: HTMLElement;
    home: HTMLElement | null;
    view: ReturnType<typeof cameraFor>;
    base: DOMRect;
    /** Where the finger took the cover, as a part of its size. */
    grab: [number, number];
    at: [x: number, y: number, s: number];
    velocity: [number, number];
    /** What goes with the cover. */
    words: HTMLElement | null;
    bodies: HTMLElement[];
    run: SpringRun | null;
    animations: Animation[];
  } | null = null;

  /** Where the home page comes up under the pulled cover, the work's words are gone before the home page's words are there. */
  const wordsAt = (p: number) =>
    Math.max(0, 1 - p * (direction.camera ? 4.5 : 1.6));
  const homeAt = (p: number) =>
    direction.camera ? Math.max(0, p - 0.18) * 0.9 : p * 0.7;

  function showPull() {
    if (!pull) return;
    const { el, base, at, view, home } = pull;
    const [x, y, s] = at;
    el.style.transformOrigin = "0 0";
    el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${s})`;
    if (pull.words)
      pull.words.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    const p = Math.min(1, Math.abs(y) / (innerHeight * 0.4));
    for (const body of pull.bodies) body.style.opacity = String(wordsAt(p));
    if (home) home.style.opacity = String(homeAt(p));
    if (view)
      view.camera.style.transform = view.transform(
        base.left + x,
        base.top + y,
        base.width * s,
      );
  }
  function beginPull(x: number, y: number): boolean {
    const layer = currentLayer();
    const el = layer?.querySelector<HTMLElement>("[data-slide] [data-cover]");
    if (!layer || !el || !slugOf(here)) return false;
    land(el);
    const base = el.getBoundingClientRect();
    const home = layerFor(__BASE__);
    if (home && !home.isConnected) {
      const index = navigation.currentEntry?.index ?? 0;
      const key = navigation.entries()[index - 1]?.key;
      const top = (key && scrolls.get(key)) || 0;
      home.dataset.out = "";
      home.inert = true;
      home.style.cssText = `position:fixed;z-index:0;left:0;right:0;top:${-top}px;opacity:0`;
      layer.before(home);
      prepareCovers(home);
      direction.attached?.(home, slugOf(here));
      direction.shown?.(home, top);
    }
    layer.style.position = "relative";
    layer.style.zIndex = "1";
    const twin = coverIn(home, slugOf(here));
    const cell = twin?.parentElement?.getBoundingClientRect();
    if (home && cell && !onScreen(cell)) {
      const top = Number.parseFloat(home.style.top) || 0;
      const y =
        direction.reveal?.(slugOf(here) ?? "") ??
        Math.max(0, cell.top + cell.height / 2 - innerHeight / 2 - top);
      home.style.top = `${-y}px`;
      direction.shown?.(home, y);
    }
    const both = sameWords(el, twin);
    if (twin) twin.style.visibility = "hidden";
    if (both?.[1]) both[1].style.visibility = "hidden";
    const words = both?.[0] ?? null;
    const bodies = [
      ...layer.querySelectorAll<HTMLElement>("[data-body]"),
      ...(words ? [] : [wordsOf(el)]),
    ].filter((b) => b !== null);
    // What a finger moves must not be painted again for every frame.
    el.style.willChange = "transform";
    if (words) words.style.willChange = "transform";
    for (const b of bodies) b.style.willChange = "opacity";
    if (home) home.style.willChange = "opacity";
    pull = {
      el,
      layer,
      home,
      view: twin?.parentElement ? cameraFor(twin.parentElement) : null,
      base,
      grab: [(x - base.left) / base.width, (y - base.top) / base.height],
      at: [0, 0, 1],
      velocity: [0, 0],
      words,
      bodies,
      run: null,
      animations: [],
    };
    if (pull.view) pull.view.camera.style.willChange = "transform";
    return true;
  }
  /** The page is no longer held; what it showed stays until the change that follows takes it over. */
  function endPull() {
    if (!pull) return;
    for (const a of pull.animations) a.cancel();
    pull = null;
  }
  function settlePull() {
    if (!pull) return;
    const { at, velocity, el, base, view, home, words, bodies } = pull;
    const done = () => {
      endPull();
      if (home && home.dataset.out === "") {
        home.remove();
        clean(home);
      }
      el.style.cssText = "";
      if (words) words.style.cssText = "";
      for (const b of bodies) b.style.cssText = "";
    };
    if (reduced()) return done();
    const move = {
      offsets: [at[0], at[1], at[2] - 1],
      velocities: [velocity[0], velocity[1], 0],
      rest: [0.3, 0.3, 0.001],
    };
    const spring = throwSpring(at[1], velocity[1]);
    const add = (target: Element, frame: (v: number[]) => Keyframe) => {
      const r = new SpringRun(target, spring, move, frame);
      pull?.animations.push(r.animation);
      return r;
    };
    const p = (y: number) => Math.min(1, Math.abs(y) / (innerHeight * 0.4));
    pull.run = add(el, ([x = 0, y = 0, s = 0]) => ({
      transform: `translate3d(${x}px, ${y}px, 0) scale(${1 + s})`,
    }));
    if (words)
      add(words, ([x = 0, y = 0]) => ({
        transform: `translate3d(${x}px, ${y}px, 0)`,
      }));
    for (const body of bodies)
      add(body, ([, y = 0]) => ({ opacity: wordsAt(p(y)) }));
    if (home) add(home, ([, y = 0]) => ({ opacity: homeAt(p(y)) }));
    if (view)
      add(view.camera, ([x = 0, y = 0, s = 0]) => ({
        transform: view.transform(
          base.left + x,
          base.top + y,
          base.width * (1 + s),
        ),
      }));
    pull.run.animation.onfinish = done;
  }
  function pulls() {
    let finger: {
      id: number;
      x: number;
      y: number;
      state: "undecided" | "ours" | "theirs";
      from: [number, number, number];
      samples: [t: number, x: number, y: number][];
    } | null = null;
    // A touch that begins to pull a page at its top down belongs to the pull, not to the browser's scroll or reload.
    addEventListener(
      "touchmove",
      (e) => {
        if (!finger || e.touches.length !== 1 || !e.cancelable) return;
        const t = e.touches[0];
        if (!t) return;
        const dy = t.clientY - finger.y;
        const dx = Math.abs(t.clientX - finger.x);
        if (
          finger.state === "ours" ||
          (finger.state === "undecided" && scrollY <= 0 && dy > 0 && dy > dx)
        )
          e.preventDefault();
      },
      { passive: false },
    );
    addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "touch" || !e.isPrimary) {
        if (finger?.state === "ours") release(0, 0);
        finger = null;
        return;
      }
      if (!slugOf(here) || (visualViewport?.scale ?? 1) > 1.01) return;
      finger = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        state: "undecided",
        from: [0, 0, 1],
        samples: [],
      };
      // Caught on its way back.
      const now = pull?.run?.now().offsets;
      if (pull && now) {
        for (const a of pull.animations) a.cancel();
        pull.animations = [];
        pull.run = null;
        pull.at = [now[0] ?? 0, now[1] ?? 0, 1 + (now[2] ?? 0)];
        finger.from = [...pull.at];
        finger.state = "ours";
        showPull();
      }
    });
    addEventListener("pointermove", (e) => {
      if (!finger || e.pointerId !== finger.id || finger.state === "theirs")
        return;
      const dx = e.clientX - finger.x;
      const dy = e.clientY - finger.y;
      if (finger.state === "undecided") {
        if (Math.hypot(dx, dy) < 10) return;
        if (dy < Math.abs(dx) || scrollY > 0 || pager.velocity() !== 0) {
          finger.state = "theirs";
          return;
        }
        if (!beginPull(e.clientX, e.clientY)) {
          finger.state = "theirs";
          return;
        }
        finger.state = "ours";
        finger.x = e.clientX;
        finger.y = e.clientY;
        showPull();
        return;
      }
      if (!pull) return;
      const y = finger.from[1] + dy;
      // Upwards there is nothing to reach.
      const down = y > 0 ? y : y * 0.25;
      const s = direction.steady
        ? 1
        : 1 - 0.35 * Math.min(1, Math.max(0, down) / (innerHeight * 0.7));
      // The point the finger took stays under the finger while the cover shrinks.
      const shrunk = finger.from[2] - s;
      pull.at = [
        finger.from[0] + dx + shrunk * pull.base.width * pull.grab[0],
        down + shrunk * pull.base.height * pull.grab[1],
        s,
      ];
      finger.samples.push([e.timeStamp, e.clientX, e.clientY]);
      while (e.timeStamp - (finger.samples[0]?.[0] ?? 0) > 100)
        finger.samples.shift();
      showPull();
    });
    const release = (vx: number, vy: number) => {
      if (!pull) return;
      pull.velocity = [vx, vy];
      if (pull.at[1] + project(vy) > innerHeight * 0.3) back();
      else settlePull();
    };
    const end = (e: PointerEvent) => {
      if (!finger || e.pointerId !== finger.id) return;
      const { state, samples } = finger;
      finger = null;
      if (state !== "ours") return;
      const [t0, x0, y0] = samples[0] ?? [0, 0, 0];
      const [t1, x1, y1] = samples.at(-1) ?? [0, 0, 0];
      const thrown =
        e.type === "pointerup" && t1 - t0 > 8 && e.timeStamp - t1 < 60;
      const per = thrown ? 1000 / (t1 - t0) : 0;
      if (e.type === "pointercancel") settlePull();
      else release((x1 - x0) * per, (y1 - y0) * per);
    };
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
  }

  // ---- controls ---------------------------------------------------------------

  /** Everything that can be pressed answers when it is touched, not when it is let go. */
  function presses() {
    let pressed: HTMLElement | null = null;
    let from = [0, 0];
    const lift = () => {
      if (pressed) delete pressed.dataset.pressed;
      pressed = null;
    };
    addEventListener("pointerdown", (e) => {
      lift();
      const el = (e.target as Element).closest<HTMLElement>("a, button");
      pressed = el;
      // A finger that lands to scroll presses nothing: like a scroll view, wait until it has rested a moment.
      if (el && e.pointerType === "touch" && el.closest("[data-with]"))
        setTimeout(() => {
          if (pressed === el) el.dataset.pressed = "";
        }, 70);
      else if (el) el.dataset.pressed = "";
      from = [e.clientX, e.clientY];
    });
    addEventListener("pointermove", (e) => {
      if (
        pressed &&
        Math.hypot(e.clientX - (from[0] ?? 0), e.clientY - (from[1] ?? 0)) > 10
      )
        lift();
    });
    addEventListener("pointerup", lift);
    addEventListener("pointercancel", lift);
  }

  function themes() {
    const system = matchMedia("(prefers-color-scheme: light)");
    document
      .querySelector("[data-theme-toggle]")
      ?.addEventListener("click", () => {
        const { dataset } = document.documentElement;
        const light = dataset.theme
          ? dataset.theme === "light"
          : system.matches;
        const next = light ? "dark" : "light";
        if ((next === "light") === system.matches) {
          delete dataset.theme;
          localStorage.removeItem("theme");
        } else {
          dataset.theme = next;
          localStorage.setItem("theme", next);
        }
      });
  }

  presses();
  themes();
  prepareCovers(document);
  if (first) {
    direction.attached?.(first, undefined);
    direction.arrived?.(first);
  }
  addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const press = (selector: string) =>
      currentLayer()?.querySelector<HTMLElement>(selector)?.click();
    if (e.key === "Escape") press("[data-back]");
    if (e.key === "ArrowRight") press('[data-step="1"]');
    if (e.key === "ArrowLeft") press('[data-step="-1"]');
  });
  performance.mark("lab-ready");
  if (!("navigation" in window)) return { open: () => false, layerFor };

  pulls();
  document.addEventListener("click", (e) => {
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0
    )
      return;
    const link = (e.target as Element).closest<HTMLAnchorElement>("a");
    if (!link || link.origin !== location.origin) return;
    const { step } = link.dataset;
    if (step) {
      if (pager.step(step === "1" ? 1 : -1)) e.preventDefault();
    } else if ("back" in link.dataset) {
      e.preventDefault();
      back();
    } else if (!link.hash && open(link.pathname)) e.preventDefault();
  });
  navigation.addEventListener("navigate", (event) => {
    const path = pathOf(event.destination.url);
    if (
      !event.canIntercept ||
      event.hashChange ||
      event.downloadRequest !== null ||
      event.formData ||
      event.navigationType === "reload" ||
      !(layers.has(path) || pages.has(path))
    )
      return;
    const leaving = navigation.currentEntry?.key;
    const top = scrollY;
    event.intercept({
      scroll: "manual",
      focusReset: "manual",
      handler: async () => {
        if (event.info === DONE || path === here) return;
        if (leaving) scrolls.set(leaving, top);
        // A phone's edge swipe has already been animated by the browser.
        change(
          path,
          scrolls.get(event.destination.key) ?? 0,
          event.hasUAVisualTransition,
        );
      },
    });
  });
  if (
    !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData
  )
    whenIdle(async () => {
      try {
        const response = await fetch(__PAGES__);
        const all: Record<string, PageData> = await response.json();
        for (const [path, page] of Object.entries(all))
          pages.set(__BASE__ + path, page);
        performance.mark("lab-pages");
        const waiting = [...pages];
        const next = () => {
          const page = waiting.shift();
          if (!page) return;
          if (!layers.has(page[0])) parse(...page);
          whenIdle(next);
        };
        next();
      } catch {
        // Offline: links load their pages as usual.
      }
    });
  return { open, layerFor };
}
