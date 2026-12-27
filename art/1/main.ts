/** Direction 1: the deck, its light, and pulling a work out of it. */
import { currentLayer, reduced } from "../../lab/page.ts";
import { project, throwSpring } from "../../lab/pager.ts";
import { SpringRun } from "../../lab/spring.ts";
import { slugOf, start } from "../engine.ts";

const glow = new Map<string, HTMLElement>();
for (const el of document.querySelectorAll<HTMLElement>("#glow i"))
  glow.set(el.dataset.glow ?? "", el);

/** Each work's share of the light, 0 to 1. */
let shares: Record<string, number> = {};
let eased = 0;
function light(next: Record<string, number>, ease: boolean) {
  shares = next;
  cancelAnimationFrame(eased);
  const step = () => {
    let moving = false;
    for (const [slug, el] of glow) {
      const to = shares[slug] ?? 0;
      const now = Number(el.style.opacity || 0);
      const value = ease ? now + (to - now) * 0.12 : to;
      const at = Math.abs(to - value) < 0.004 ? to : value;
      if (at !== to) moving = true;
      if (at !== now) el.style.opacity = at === 0 ? "" : String(at);
    }
    if (moving) eased = requestAnimationFrame(step);
  };
  step();
}

const deckOf = (layer: HTMLElement | null) =>
  layer?.querySelector<HTMLElement>("[data-deck]") ?? null;

/** The deck's light and ticks for where it is scrolled to. */
function follow(deck: HTMLElement, ease = false) {
  const middle = deck.scrollLeft + deck.clientWidth / 2;
  const next: Record<string, number> = {};
  const cards = [...deck.children] as HTMLElement[];
  let nearest = 0;
  let distance = Number.POSITIVE_INFINITY;
  for (const [i, card] of cards.entries()) {
    const away = Math.abs(card.offsetLeft + card.offsetWidth / 2 - middle);
    if (away < distance) {
      distance = away;
      nearest = i;
    }
    const { slug } = card.dataset;
    if (slug) next[slug] = Math.max(0, 1 - away / (card.offsetWidth * 1.25));
  }
  light(next, ease);
  const ticks = deck.parentElement?.querySelectorAll("[data-scrub] i") ?? [];
  for (const [i, tick] of ticks.entries())
    tick.toggleAttribute("data-on", i === nearest);
}
const centerOf = (deck: HTMLElement, card: HTMLElement) =>
  card.offsetLeft + card.offsetWidth / 2 - deck.clientWidth / 2;

/** Where the deck was when it was left. */
let left = 0;
const site = start({
  attached(layer, slug) {
    const deck = deckOf(layer);
    if (!deck || (deck.dataset.ready === "" && !slug && left === 0)) return;
    const card = slug
      ? deck.querySelector<HTMLElement>(`[data-slug="${slug}"]`)
      : null;
    deck.style.scrollBehavior = "auto";
    deck.scrollLeft = left;
    // Where the reader left it, unless they have come to another work since.
    const r = card?.getBoundingClientRect();
    if (card && r && (r.left < 0 || r.right > innerWidth))
      deck.scrollLeft = centerOf(deck, card);
    prepare(layer, deck);
  },
  arrived(layer) {
    const deck = deckOf(layer);
    if (deck) return follow(deck, true);
    const slug = slugOf(location.pathname);
    const work = layer.querySelector<HTMLElement>("[data-work]")?.dataset.work;
    light(work ? { [work]: 1 } : slug ? { [slug]: 1 } : {}, true);
  },
  dragged(towards, progress) {
    const here =
      currentLayer()?.querySelector<HTMLElement>("[data-work]")?.dataset.work;
    const there =
      towards?.querySelector<HTMLElement>("[data-work]")?.dataset.work;
    if (!here) return;
    light(
      there ? { [here]: 1 - progress, [there]: progress } : { [here]: 1 },
      !there,
    );
  },
});

function prepare(layer: HTMLElement, deck: HTMLElement) {
  if (deck.dataset.ready === "") return;
  deck.dataset.ready = "";
  deck.addEventListener(
    "scroll",
    () => {
      if (!deck.isConnected || "out" in layer.dataset) return;
      left = deck.scrollLeft;
      follow(deck);
    },
    { passive: true },
  );
  scrub(deck, layer);
  lift(deck);
  const go = (by: number) => {
    const cards = [...deck.children] as HTMLElement[];
    const now = cards.findIndex(
      (c) => Math.abs(centerOf(deck, c) - deck.scrollLeft) < c.offsetWidth / 2,
    );
    const next = cards[Math.max(0, now + by)];
    if (next)
      deck.scrollTo({
        left: centerOf(deck, next),
        behavior: reduced() ? "instant" : "smooth",
      });
  };
  // A work that is only partly on the screen comes to the middle first; one that is all there opens at once.
  deck.addEventListener("click", (e) => {
    const card = (e.target as Element).closest<HTMLElement>("[data-slug]");
    const cover = card?.querySelector("[data-cover]")?.getBoundingClientRect();
    if (!card || !cover) return;
    if (cover.left >= -1 && cover.right <= innerWidth + 1) return;
    e.preventDefault();
    deck.scrollTo({
      left: centerOf(deck, card),
      behavior: reduced() ? "instant" : "smooth",
    });
  });
  addEventListener("keydown", (e) => {
    if (!deck.isConnected || "out" in layer.dataset || e.defaultPrevented)
      return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      go(e.key === "ArrowRight" ? 1 : -1);
    }
  });
  // A mouse wheel turns up and down only.
  let turned = 0;
  deck.addEventListener(
    "wheel",
    (e) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if ((e.target as Element).closest("ol")) return;
      e.preventDefault();
      if (e.timeStamp - turned < 220 || Math.abs(e.deltaY) < 8) return;
      turned = e.timeStamp;
      go(Math.sign(e.deltaY));
    },
    { passive: false },
  );
}

function scrub(deck: HTMLElement, layer: HTMLElement) {
  const bar = layer.querySelector<HTMLElement>("[data-scrub]");
  if (!bar) return;
  const to = (e: PointerEvent) => {
    const r = bar.getBoundingClientRect();
    const cards = [...deck.children] as HTMLElement[];
    const at =
      Math.min(0.999, Math.max(0, (e.clientX - r.left) / r.width)) *
        cards.length -
      0.5;
    const a = cards[Math.max(0, Math.floor(at))];
    const b = cards[Math.min(cards.length - 1, Math.floor(at) + 1)];
    if (!a || !b) return;
    const part = Math.max(0, at) % 1;
    deck.scrollLeft = centerOf(deck, a) * (1 - part) + centerOf(deck, b) * part;
  };
  bar.addEventListener("pointerdown", (e) => {
    bar.setPointerCapture(e.pointerId);
    bar.dataset.pressed = "";
    deck.style.scrollSnapType = "none";
    to(e);
  });
  bar.addEventListener("pointermove", (e) => {
    if ("pressed" in bar.dataset) to(e);
  });
  const end = () => {
    if (!("pressed" in bar.dataset)) return;
    delete bar.dataset.pressed;
    const middle = deck.scrollLeft;
    const nearest = ([...deck.children] as HTMLElement[]).sort(
      (a, b) =>
        Math.abs(centerOf(deck, a) - middle) -
        Math.abs(centerOf(deck, b) - middle),
    )[0];
    if (nearest)
      deck.scrollTo({ left: centerOf(deck, nearest), behavior: "smooth" });
    setTimeout(() => {
      if (!("pressed" in bar.dataset)) deck.style.scrollSnapType = "";
    }, 400);
  };
  bar.addEventListener("pointerup", end);
  bar.addEventListener("pointercancel", end);
}

/** Pulled up, a cover comes with the finger, and let go it opens. */
function lift(deck: HTMLElement) {
  let held: {
    id: number;
    link: HTMLAnchorElement;
    box: HTMLElement;
    x: number;
    y: number;
    from: number;
    ours: boolean;
    samples: [number, number][];
  } | null = null;
  let run: SpringRun | null = null;
  let at = 0;
  const place = (y: number) => {
    at = y;
    if (held) held.box.style.translate = y ? `0 ${y}px` : "";
  };
  deck.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch" || !e.isPrimary) return;
    const link = (e.target as Element).closest<HTMLAnchorElement>(
      "[data-slug] > a",
    );
    const box = link?.querySelector<HTMLElement>(".cover");
    if (!link || !box) return;
    const caught = run?.now().offsets[0];
    run?.animation.cancel();
    run = null;
    held = {
      id: e.pointerId,
      link,
      box,
      x: e.clientX,
      y: e.clientY,
      from: caught ?? 0,
      ours: caught !== undefined,
      samples: [],
    };
    place(held.from);
  });
  addEventListener("pointermove", (e) => {
    if (!held || e.pointerId !== held.id) return;
    const dy = e.clientY - held.y;
    if (!held.ours) {
      if (Math.hypot(dy, e.clientX - held.x) < 10) return;
      if (Math.abs(dy) < Math.abs(e.clientX - held.x)) {
        held = null;
        return;
      }
      held.ours = true;
      held.y = e.clientY;
      return;
    }
    const y = held.from + dy;
    place(y < 0 ? y : y * 0.25);
    held.samples.push([e.timeStamp, e.clientY]);
    while (e.timeStamp - (held.samples[0]?.[0] ?? 0) > 100)
      held.samples.shift();
  });
  const end = (e: PointerEvent) => {
    if (!held || e.pointerId !== held.id) return;
    const { ours, samples, link, box } = held;
    held = null;
    if (!ours) return;
    const [t0, y0] = samples[0] ?? [0, 0];
    const [t1, y1] = samples.at(-1) ?? [0, 0];
    const velocity =
      e.type === "pointerup" && t1 - t0 > 8 && e.timeStamp - t1 < 60
        ? ((y1 - y0) / (t1 - t0)) * 1000
        : 0;
    if (
      e.type === "pointerup" &&
      at + project(velocity) < -innerHeight * 0.18 &&
      site.open(link.pathname)
    ) {
      box.style.translate = "";
      return;
    }
    const from = at;
    box.style.translate = "";
    if (reduced() || !from) return;
    run = new SpringRun(
      box,
      throwSpring(from, velocity),
      { offsets: [from], velocities: [velocity], rest: [0.3] },
      ([y = 0]) => ({ translate: `0 ${y}px` }),
    );
    const mine = run;
    run.animation.onfinish = () => {
      mine.animation.cancel();
      if (run === mine) run = null;
    };
  };
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
}

const layer = currentLayer();
const deck = deckOf(layer);
if (layer && deck) {
  prepare(layer, deck);
  follow(deck);
}
