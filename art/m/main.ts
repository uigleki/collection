/** Direction M: the overview, the list, and the way from one to the other. */
import { currentLayer, reduced } from "../../lab/page.ts";
import { start } from "../engine.ts";
import { Drift, handle } from "../h/drift.ts";
import { origin, view } from "../k/body.ts";
import { Arrivals } from "./arrivals.ts";
import { Light } from "./light.ts";
import { letters, Travel } from "./travel.ts";

const light = new Light();
const workOf = (layer: HTMLElement | null) =>
  layer?.querySelector<HTMLElement>("[data-work]")?.dataset.work;

/** What the reader looks at, and how far down the screen it stands. */
interface Mark {
  el: HTMLElement;
  at: number;
}
interface Row {
  el: HTMLElement;
  y: number;
}
interface Home {
  layer: HTMLElement;
  start(): void;
  stop(): void;
  place(y: number): void;
  reveal(slug: string): number | undefined;
}
let home: Home | null = null;

function meet(layer: HTMLElement) {
  if (home || !layer.querySelector("[data-home]")) return;
  const find = (s: string) => layer.querySelector<HTMLElement>(s);
  const [overview, list, works, songs, titles, end] = [
    find(".overview"),
    find(".list"),
    find(".works"),
    find(".songs"),
    find(".titles"),
    find(".end"),
  ];
  if (!overview || !list || !works || !songs || !titles || !end) return;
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
  /** The rows only move while somebody can see them. */
  let drifting = false;
  const drift = (on: boolean) => {
    if (on === drifting) return;
    drifting = on;
    for (const one of drifts.values()) on ? one.coast() : one.still();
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
    link.style.visibility = "hidden";
    return {
      flyers: all.map((one) => ({ ...one, y: one.y + down - up })),
      done() {
        for (const { el } of all) el.remove();
        line.style.visibility = "";
        link.style.visibility = "";
      },
    };
  };
  const toList = (row: HTMLElement) => {
    if (travel.turn(1)) return;
    travel.stop();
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
        done: () => along?.done(),
      },
      1,
    );
    jumped(down);
  };
  const toOverview = (row: HTMLElement | null) => {
    if (travel.turn(0)) return jumped(left);
    travel.stop();
    drift(false);
    const down = scrollY;
    if (down <= left) return;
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
        done: () => along?.done(),
      },
      0,
    );
    jumped(left);
  };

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
  const measure = () => {
    const all = [...works.children, ...songs.children] as HTMLElement[];
    rows = all.map((el) => ({ el, y: origin(el)[1] }));
    light.measure([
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
    light.to(light.look(), fresh);
    remember();
    wake();
  };
  const run = (now: number) => {
    frame = 0;
    if (!active) return;
    if (!view.look(now)) {
      if (!still) arrivals.settle();
    } else if (!still && !travel.busy) arrivals.look();
    if (!travel.busy) {
      restore();
      drift(overviewSeen());
    }
    if (!view.rushing) light.to(light.look());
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
  home = {
    layer,
    start() {
      active = true;
      light.to(light.look());
      wake();
    },
    stop() {
      active = false;
      cancelAnimationFrame(frame);
      frame = 0;
      travel.stop();
      drift(false);
    },
    place: (y) => jumped(y),
    reveal: (slug) => {
      const row = list.querySelector<HTMLElement>(`[id="${slug}"]`);
      return row ? reveal(row) : undefined;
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
    if (kept)
      scrollTo({
        top: origin(kept.el)[1] - kept.at * innerHeight,
        behavior: "instant",
      });
    settle();
  };
  new ResizeObserver(again).observe(list);
  addEventListener("resize", again);
  document.fonts.ready.then(() => {
    if (currentLayer() === layer) settle();
  });
  addEventListener("scroll", wake, { passive: true });
  if (still) return;

  handle(titles, (target) => {
    const row = target.closest<HTMLElement>("ul");
    return (row && drifts.get(row)) ?? null;
  });
  // What the pointer is on, or the keyboard, does not drift away.
  titles.addEventListener("pointerover", ({ target, pointerType }) => {
    if (pointerType !== "mouse" || !drifting) return;
    const over = (target as Element).closest("ul");
    for (const [row, one] of drifts) row === over ? one.hold() : one.coast();
  });
  titles.addEventListener("pointerleave", ({ pointerType }) => {
    if (pointerType === "mouse" && drifting)
      for (const one of drifts.values()) one.coast();
  });
  titles.addEventListener("focusin", ({ target }) => {
    const el = target as HTMLElement;
    const row = el.closest<HTMLElement>("ul");
    const one = row && drifts.get(row);
    if (!one || !el.matches(":focus-visible")) return;
    one.place(innerWidth * 0.2 - el.offsetLeft);
  });

  /** The address says where the reader is, so Back leads back to the overview. */
  const FLY = "fly";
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
    row.querySelector<HTMLElement>("a")?.focus({ preventScroll: true });
  });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && location.hash && currentLayer() === layer)
      history.back();
  });
  if (!("navigation" in window)) return;
  const rowAt = (url: string) =>
    list.querySelector<HTMLElement>(`[id="${new URL(url).hash.slice(1)}"]`);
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
        if (to) toList(to);
        else toOverview(from);
      },
    });
  });
}

start({
  camera: true,
  steady: true,
  attached: meet,
  leaving(layer) {
    if (home?.layer === layer) home.stop();
  },
  shown(layer, y) {
    if (home?.layer === layer) home.place(y);
  },
  reveal: (slug) => home?.reveal(slug),
  arrived(layer) {
    if (home?.layer === layer) home.start();
    else light.to(workOf(layer));
  },
  dragged(towards, progress) {
    const here = workOf(currentLayer());
    if (!here) return;
    const there = workOf(towards);
    if (there) light.mix(here, there, progress);
    else light.to(here);
  },
});
