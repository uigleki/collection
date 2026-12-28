/** The home page: the overview, the list, and the way from the one to the other. */
import { Arrivals } from "./arrivals.ts";
import { Drift, handle } from "./drift.ts";
import { ground } from "./ground.ts";
import { letters } from "./letters.ts";
import { currentLayer, origin, reduced, view } from "./screen.ts";
import { Travel } from "./travel.ts";

/** Marks a navigation whose flight has already set out, and one that leads to the start. */
const [FLY, START] = ["fly", "start"];

/** What the reader looks at, and how far down the screen it stands. */
interface Mark {
  el: HTMLElement;
  at: number;
}
interface Row {
  el: HTMLElement;
  y: number;
}
export interface Home {
  readonly layer: HTMLElement;
  start(): void;
  stop(): void;
  /** The page is scrolled to here. */
  place(y: number): void;
  /** Where it is scrolled to when it shows a work. */
  reveal(slug: string): number | undefined;
  pause(on: boolean): void;
  /** Nobody does anything, or somebody does again. */
  rest(on: boolean): void;
  /** The page is about to be loaded again, with motion or without it, and the browser will scroll to where it is now. */
  reload(): void;
}

export function meet(layer: HTMLElement): Home | null {
  const find = (s: string) => layer.querySelector<HTMLElement>(s);
  const [overview, list, works, songs, titles, end, up] = [
    find(".overview"),
    find(".list"),
    find(".works"),
    find(".songs"),
    find(".titles"),
    find(".end"),
    find(".up"),
  ];
  if (!overview || !list || !works || !songs || !titles || !end || !up)
    return null;
  // Without motion a link goes to its place as any link does, and only the ground changes.
  const still = reduced();

  // ---- the overview -------------------------------------------------------------

  const inList = (link: HTMLAnchorElement) =>
    list.querySelector<HTMLElement>(`[id="${link.hash.slice(1)}"]`);
  /** The one that can be seen: a title stands three times in its row. */
  const linkTo = (row: HTMLElement) =>
    [
      ...overview.querySelectorAll<HTMLAnchorElement>(`a[href="#${row.id}"]`),
    ].find((one) => {
      const { left, right } = one.getBoundingClientRect();
      return right > 40 && left < innerWidth - 40;
    });
  const drifts = new Map<HTMLElement, Drift>();
  if (!still)
    for (const row of titles.querySelectorAll<HTMLElement>("ul")) {
      // Three times over, and so it can go round unseen. The one in the middle is what the keyboard gets to.
      const copies = () =>
        [...row.children].map((li) => {
          const copy = li.cloneNode(true) as HTMLElement;
          copy.setAttribute("aria-hidden", "true");
          copy.querySelector("a")?.setAttribute("tabindex", "-1");
          return copy;
        });
      const [before, after] = [copies(), copies()];
      row.prepend(...before);
      row.append(...after);
      drifts.set(row, new Drift(row, drifts.size % 2 ? -11 : -15));
    }
  /** The row the mouse is on. */
  let over: HTMLElement | null = null;
  /** At its own pace, or standing if the mouse or the keyboard is on it. */
  const go = (row: HTMLElement, one: Drift, fade?: number) =>
    row === over || row.querySelector(":focus-visible")
      ? one.hold()
      : one.coast(undefined, undefined, fade);
  /** The rows only move while somebody can see them. */
  let drifting = false;
  const drift = (on: boolean) => {
    if (on === drifting) return;
    drifting = on;
    // Where the mouse goes from now on is not heard.
    if (!on) over = null;
    for (const [row, one] of drifts)
      if (on) go(row, one);
      else one.still();
  };
  /** Covers that are on their way or in the list, and so not up here. */
  const away = new Set<HTMLElement>();
  /** They are back as soon as nobody sees them come back. */
  const restore = (all = false) => {
    for (const el of away) {
      const r = el.getBoundingClientRect();
      if (!all && r.bottom > 0 && r.top < innerHeight) continue;
      el.style.visibility = "";
      away.delete(el);
    }
  };
  const thumbOf = (row: HTMLElement) =>
    linkTo(row)?.querySelector<HTMLElement>(".box") ?? null;

  const arrivals = new Arrivals((row) => {
    const box = thumbOf(row);
    if (!box) return null;
    const { top, height } = box.getBoundingClientRect();
    if (top + height * 0.4 < 0) return null;
    away.add(box);
    return box;
  });

  // ---- the way to a place in the list -----------------------------------------------

  const travel = new Travel(overview, list, titles);
  const blocks = [
    ...list.querySelectorAll<HTMLElement>(
      ".works > li, .music h2, .songs > li",
    ),
  ];
  /** Where the page was when the reader left the overview. */
  let left = 0;
  const reveal = (row: HTMLElement) => {
    const cover = row.querySelector<HTMLElement>("[data-mover]");
    const y = origin(cover ?? row)[1];
    const high = cover?.offsetHeight ?? row.offsetHeight;
    const end = document.documentElement.scrollHeight - innerHeight;
    const room = cover ? 3.2 : 2.6;
    return Math.max(0, Math.min(end, y - (innerHeight - high) / room));
  };
  /** What goes along: the thing the reader touched. */
  const flyers = (
    row: HTMLElement,
    link: HTMLAnchorElement,
    up: number,
    down: number,
  ) => {
    const cover = row.querySelector<HTMLElement>("[data-mover]");
    if (cover) {
      const box = link.querySelector<HTMLElement>(".box");
      if (!box) return null;
      const from = box.getBoundingClientRect();
      const to = cover.getBoundingClientRect();
      box.style.visibility = "hidden";
      cover.style.zIndex = "3";
      return {
        flyers: [
          {
            el: cover,
            x: from.left - to.left,
            y: from.top - to.top + down - up,
            size: from.width / to.width,
          },
        ],
        done() {
          cover.style.zIndex = "";
          away.add(box);
          restore(scrollY < innerHeight * 0.5);
        },
      };
    }
    const line = row.querySelector<HTMLElement>(".song");
    if (!line) return null;
    const all = letters(link, line);
    line.style.visibility = "hidden";
    // It may have the keyboard's focus, which nothing hidden can keep.
    link.style.opacity = "0";
    const colored = (on: boolean) => {
      for (const { el } of all) el.toggleAttribute("data-colored", on);
      // Without this the browser would see only where it ends, and nothing would change on the way.
      void all[0]?.el.offsetWidth;
    };
    let set = false;
    return {
      flyers: all.map((one) => ({ ...one, y: one.y + down - up })),
      turned(goal: 0 | 1) {
        if (!set) colored(!goal);
        set = true;
        colored(goal === 1);
      },
      done() {
        for (const { el } of all) el.remove();
        line.style.visibility = "";
        link.style.opacity = "";
      },
    };
  };
  /** The keyboard goes on from where the reader is. */
  const focus = (el: HTMLElement | null) => el?.focus({ preventScroll: true });
  const toList = (row: HTMLElement) => {
    focus(row.querySelector("a") ?? row);
    if (travel.leadsTo(row) && travel.turn(1)) return;
    if (travel.busy) {
      travel.stop();
      scrollTo({ top: left, behavior: "instant" });
    }
    drift(false);
    // Only now: a row that stops may show the same picture with another of its copies.
    const link = linkTo(row);
    left = scrollY;
    const down = reveal(row);
    arrivals.settle(down);
    const along = link && flyers(row, link, left, down);
    travel.go(
      {
        up: left,
        down,
        flyers: along?.flyers ?? [],
        blocks,
        row,
        turned: (goal) => along?.turned?.(goal),
        done: () => along?.done(),
      },
      1,
    );
    jumped(down);
  };
  const toOverview = (row: HTMLElement | null) => {
    const own =
      row &&
      overview.querySelector<HTMLElement>(
        `a[href="#${row.id}"]:not([tabindex="-1"])`,
      );
    if (travel.turn(0)) {
      focus(own);
      return jumped(left);
    }
    travel.stop();
    drift(false);
    // A row of titles moves to show the one the keyboard is on, so this comes before anything is measured.
    focus(own);
    const down = scrollY;
    // `drift` has stopped the rows, and without a jump nothing else would let them go on.
    if (down <= left) return wake();
    const link = row && linkTo(row);
    const seen = row?.getBoundingClientRect();
    const along =
      row && link && seen && seen.bottom > 0 && seen.top < innerHeight
        ? flyers(row, link, left, down)
        : null;
    travel.go(
      {
        up: left,
        down,
        flyers: along?.flyers ?? [],
        blocks,
        row,
        turned: (goal) => along?.turned?.(goal),
        done: () => along?.done(),
      },
      0,
    );
    jumped(left);
  };

  /** The place in the list leaves the address, so that Back does not lead to it again. True if the browser goes back for that. */
  const leave = (info?: string) => {
    if (!location.hash) return false;
    const { currentEntry, entries } = window.navigation ?? {};
    const before = entries?.call(navigation)[(currentEntry?.index ?? 0) - 1];
    if (
      before?.sameDocument &&
      before.url === new URL("/", location.href).href
    ) {
      // Asked for twice, it still only goes back once.
      navigation.traverseTo(before.key, { info });
      return true;
    }
    // The reader came straight here, and what lies behind is another site.
    history.replaceState(null, "", "/");
    return false;
  };
  const toStart = () => {
    if (overviewSeen()) return;
    travel.stop();
    const seen = mark?.el.getBoundingClientRect();
    const row =
      mark && seen && seen.bottom > 0 && seen.top < innerHeight
        ? mark.el
        : null;
    left = 0;
    if (still) scrollTo({ top: 0, behavior: "instant" });
    else toOverview(row);
    if (still || !row) focus(layer.querySelector("h1"));
  };
  up.addEventListener("click", () => {
    // The flight waits for the address: the browser notes how far the page is scrolled as it leaves it, and may go back to that.
    if (!leave(START)) toStart();
    // Without motion nobody takes the navigation over, and the browser scrolls first.
    else if (still) addEventListener("popstate", toStart, { once: true });
  });

  // ---- where the reader is --------------------------------------------------------

  let frame = 0;
  let active = false;
  // The width of the window changes how long the page is, and the reader must not lose the place.
  let rows: Row[] = [];
  let mark: Mark | undefined;
  const remember = () => {
    const middle = view.y + view.height * 0.4;
    const near = rows.reduce<Row | undefined>(
      (a, b) => (a && Math.abs(a.y - middle) <= Math.abs(b.y - middle) ? a : b),
      undefined,
    );
    mark =
      near && view.y > view.height * 0.4
        ? { el: near.el, at: (near.y - view.y) / view.height }
        : undefined;
  };
  const keep = ({ el, at }: Mark) =>
    scrollTo({ top: origin(el)[1] - at * innerHeight, behavior: "instant" });
  const measure = () => {
    const all = [...works.children, ...songs.children] as HTMLElement[];
    rows = all.map((el) => ({ el, y: origin(el)[1] }));
    ground.measure([
      { key: "all", el: overview },
      ...all.map((el) => ({
        key: el.id,
        el: el.querySelector<HTMLElement>("[data-mover]") ?? el,
      })),
      { key: "end", el: end },
    ]);
    if (still) return;
    arrivals.measure(all);
    drifting = false;
    for (const one of drifts.values()) one.measure();
  };
  const overviewSeen = () => view.y < overview.offsetHeight;
  /** The page has gone somewhere else at once. */
  const jumped = (y: number, fresh = false) => {
    view.y = y;
    view.speed = 0;
    view.rushing = false;
    view.time = performance.now();
    if (!still) arrivals.settle();
    ground.to(ground.look(), fresh);
    remember();
    wake();
  };
  const run = (now: number) => {
    frame = 0;
    if (!active) return;
    const moved = view.look(now);
    up.toggleAttribute("data-below", !overviewSeen());
    if (!moved) {
      if (!still) arrivals.settle();
    } else if (!still && !travel.busy) arrivals.look();
    if (!travel.busy) {
      restore();
      drift(overviewSeen());
    }
    if (!view.rushing) ground.to(ground.look());
    remember();
    if (view.speed !== 0 || travel.busy) frame = requestAnimationFrame(run);
  };
  const wake = () => {
    if (!frame && active) frame = requestAnimationFrame(run);
  };
  const settle = () => {
    travel.stop();
    view.look(performance.now());
    measure();
    jumped(scrollY, true);
  };
  const home: Home = {
    layer,
    start() {
      active = true;
      ground.to(ground.look());
      wake();
    },
    stop() {
      active = false;
      cancelAnimationFrame(frame);
      frame = 0;
      travel.stop();
      drift(false);
    },
    place(y) {
      // The page has been out of the document, and in it again the browser would let everybody come in once more.
      for (const el of list.querySelectorAll("[data-comes]"))
        el.removeAttribute("data-comes");
      // The window may have changed while another page was shown.
      if (innerWidth !== width || height() !== tall) {
        width = innerWidth;
        tall = height();
        measure();
      }
      jumped(y);
    },
    reveal: (slug) => {
      const row = list.querySelector<HTMLElement>(`[id="${slug}"]`);
      return row ? reveal(row) : undefined;
    },
    pause(on) {
      for (const one of drifts.values()) {
        one.pause(on);
        if (drifting) one.coast();
      }
    },
    rest(on) {
      for (const [row, one] of drifts) {
        one.rest(on);
        // It takes its time to stand, as the ground does.
        if (drifting) go(row, one, on ? 1 : undefined);
      }
    },
    reload() {
      // The page may have been scrolled since the last frame.
      view.look(performance.now());
      remember();
      // The new page has every title once, and the overview is as high as they are.
      for (const copy of titles.querySelectorAll("[aria-hidden]"))
        copy.remove();
      if (mark) keep(mark);
    },
  };
  if (!still) list.dataset.live = "";
  settle();
  const height = () => list.offsetHeight + overview.offsetHeight;
  let tall = height();
  let width = innerWidth;
  const again = () => {
    if (currentLayer() !== layer) return;
    const now = height();
    // A phone's address bar coming and going changes only the height of the screen.
    if (!now || (now === tall && innerWidth === width)) return;
    const kept = innerWidth === width ? undefined : mark;
    tall = now;
    width = innerWidth;
    if (kept) keep(kept);
    settle();
  };
  new ResizeObserver(again).observe(list);
  addEventListener("resize", again);
  document.fonts.ready.then(() => {
    if (currentLayer() === layer) settle();
  });
  addEventListener("scroll", wake, { passive: true });
  if (still) return home;

  home.pause("paused" in document.documentElement.dataset);
  handle(titles, (target) => {
    const row = target.closest<HTMLElement>("ul");
    return row ? drifts.get(row) : undefined;
  });
  // What the pointer is on, or the keyboard, does not drift away.
  titles.addEventListener("pointerover", ({ target, pointerType }) => {
    if (pointerType !== "mouse" || !drifting) return;
    over = (target as Element).closest("ul");
    for (const [row, one] of drifts) go(row, one);
  });
  titles.addEventListener("pointerleave", ({ pointerType }) => {
    if (pointerType !== "mouse") return;
    over = null;
    if (drifting) for (const [row, one] of drifts) go(row, one);
  });
  titles.addEventListener("focusin", ({ target }) => {
    const el = target as HTMLElement;
    const row = el.closest<HTMLElement>("ul");
    const one = row && drifts.get(row);
    // What is on its way to it must find it where it was.
    if (!one || travel.busy || !el.matches(":focus-visible")) return;
    one.place(innerWidth * 0.2 - el.offsetLeft);
  });
  titles.addEventListener("focusout", ({ target }) => {
    const row = (target as Element).closest("ul");
    if (row && drifting) drifts.get(row)?.coast();
  });

  const rowAt = (url: string) =>
    list.querySelector<HTMLElement>(`[id="${new URL(url).hash.slice(1)}"]`);
  // The address says where the reader is, so Back leads back to the overview.
  overview.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey)
      return;
    const link = (e.target as Element).closest<HTMLAnchorElement>("a");
    const row = link && inList(link);
    if (!link || !row) return;
    e.preventDefault();
    if ("navigation" in window)
      navigation.navigate(link.hash, {
        history: location.hash ? "replace" : "push",
        info: FLY,
      });
    else history.pushState(null, "", link.hash);
    toList(row);
  });
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || currentLayer() !== layer) return;
    const row = location.hash && rowAt(location.href);
    if (!row) return;
    if (!leave()) toOverview(row);
  });
  if (!("navigation" in window)) return home;
  navigation.addEventListener("navigate", (event) => {
    if (
      !event.hashChange ||
      !event.canIntercept ||
      currentLayer() !== layer ||
      (event.info !== FLY && event.navigationType !== "traverse")
    )
      return;
    const from = rowAt(location.href);
    const to = rowAt(event.destination.url);
    event.intercept({
      scroll: "manual",
      focusReset: "manual",
      handler: async () => {
        if (event.info === FLY) return;
        if (event.info === START) toStart();
        else if (to) toList(to);
        else toOverview(from);
        // Once the address has changed, Safari still goes to the place it noted, Firefox does so a moment later, and it takes the focus away, though they are told not to.
        const at = scrollY;
        const own = document.activeElement as HTMLElement | null;
        const stay = () => {
          if (scrollY !== at) scrollTo({ top: at, behavior: "instant" });
          if (document.activeElement === document.body) focus(own);
        };
        const twice = () => {
          stay();
          requestAnimationFrame(stay);
        };
        addEventListener("popstate", twice, { once: true });
      },
    });
  });
  return home;
}
