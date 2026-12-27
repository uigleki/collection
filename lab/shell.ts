/** What every page has, however its pages change: theme, hints, back to top, cover fade-in and the sky. */
import { supportInterestInvokers } from "../src/lib/interest.ts";

export const reduced = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

const systemLight = matchMedia("(prefers-color-scheme: light)");
const isLight = () => {
  const { theme } = document.documentElement.dataset;
  return theme ? theme === "light" : systemLight.matches;
};

function applyTheme(choice: "light" | "dark" | null) {
  const { dataset } = document.documentElement;
  if (choice) dataset.theme = choice;
  else delete dataset.theme;
  for (const m of document.querySelectorAll<HTMLMetaElement>(
    'meta[name="theme-color"]',
  ))
    m.media = !choice
      ? `(prefers-color-scheme: ${m.dataset.theme})`
      : m.dataset.theme === choice
        ? "all"
        : "not all";
  sendSky({ light: isLight() ? 1 : 0 });
}

function toggleTheme() {
  const next = isLight() ? "dark" : "light";
  const choice = (next === "light") === systemLight.matches ? null : next;
  try {
    if (choice) localStorage.setItem("theme", choice);
    else localStorage.removeItem("theme");
  } catch {}
  applyTheme(choice);
}

/** The page the reader is on: the other one, if any, is on its way out. */
export const currentLayer = () =>
  document.querySelector<HTMLElement>("[data-layer]:not([data-out])");

/** A cover not yet loaded fades in over its placeholder; one already loaded shows at once. */
export function prepareCovers(root: ParentNode) {
  for (const img of root.querySelectorAll<HTMLImageElement>("[data-art]"))
    if (!img.complete) {
      img.style.opacity = "0";
      const show = () => {
        img.style.opacity = "";
      };
      img.addEventListener("load", show, { once: true });
      img.addEventListener("error", show, { once: true });
    }
}

// ---- the sky ---------------------------------------------------------------

/** What the sky is asked to show; the worker eases toward it. */
export interface SkyState {
  night: number;
  dim: number;
  reflection: number;
  dawn: number;
  light: number;
  reduced: boolean;
}
const sky: SkyState = {
  night: 1,
  dim: 0,
  reflection: 0,
  dawn: 0,
  light: 0,
  reduced: false,
};
let worker: Worker | null = null;
function sendSky(change: Partial<SkyState>) {
  let changed = false;
  for (const [key, value] of Object.entries(change))
    if (sky[key as keyof SkyState] !== value) changed = true;
  if (!changed) return;
  Object.assign(sky, change);
  worker?.postMessage({ state: sky });
}
export const skyState = () => sky;

const rows = new Set<number>();
let layer: HTMLElement | null = null;
const reached = new IntersectionObserver(
  (records) => {
    for (const { target, isIntersecting } of records) {
      const night = Number((target as HTMLElement).dataset.night);
      if (isIntersecting) rows.add(night);
      else rows.delete(night);
    }
    if (rows.size) sendSky({ night: Math.max(...rows) });
  },
  { rootMargin: "1000000px 0px -50% 0px" },
);
const music = new IntersectionObserver(
  (records) => sendSky({ reflection: records.at(-1)?.isIntersecting ? 1 : 0 }),
  { rootMargin: "-30% 0px -30% 0px" },
);

/** The sky follows this page from now on. */
export function followPage(next: HTMLElement) {
  reached.disconnect();
  music.disconnect();
  rows.clear();
  layer = next;
  const main = next.querySelector<HTMLElement>("main");
  document.documentElement.toggleAttribute(
    "data-pager",
    next.querySelector("[data-slide]") !== null,
  );
  if (main?.dataset.night) {
    sendSky({
      night: Number(main.dataset.night),
      dim: Number(main.dataset.dim),
      reflection: 0,
    });
  } else {
    sendSky({ dim: 0, reflection: 0 });
    for (const el of next.querySelectorAll("[data-night]")) reached.observe(el);
    for (const el of next.querySelectorAll("[data-music]")) music.observe(el);
  }
  onScroll();
}

const top = document.querySelector<HTMLElement>("[data-top]");
let queued = false;
function onScroll() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const y = scrollY;
    const range = document.documentElement.scrollHeight - innerHeight;
    const progress = range > 0 ? y / range : 0;
    sendSky({
      dawn:
        layer?.querySelector("main")?.dataset.night || progress < 0.84
          ? 0
          : (progress - 0.84) / 0.16,
    });
    if (top) {
      const shown = y > innerHeight * 1.2;
      top.inert = !shown;
      top.style.opacity = shown ? "1" : "0";
    }
  });
}

function startSky(resume?: { time: number; night: number }) {
  const host = document.getElementById("sky");
  const canvas = document.createElement("canvas");
  if (!host || !("transferControlToOffscreen" in canvas)) return;
  canvas.style.cssText = "width:100%;height:100%;display:block";
  const size = () => ({
    width: host.clientWidth,
    height: host.clientHeight,
    dpr: Math.min(devicePixelRatio, 1.75),
  });
  const offscreen = canvas.transferControlToOffscreen();
  host.append(canvas);
  worker = new Worker(new URL("./sky.worker.ts", import.meta.url), {
    type: "module",
  });
  worker.onmessage = ({ data }) => {
    if (data === "failed") {
      canvas.remove();
      worker?.terminate();
      worker = null;
    } else if (data === "shown") {
      if (!sky.reduced && !resume)
        host.style.transition = "opacity 1.8s cubic-bezier(0.16, 1, 0.3, 1)";
      host.style.opacity = "1";
      performance.mark("sky-shown");
    }
  };
  worker.postMessage(
    {
      canvas: offscreen,
      size: size(),
      state: sky,
      resume,
      // For tests on machines without a GPU.
      software:
        new URLSearchParams(location.search).has("gl") || window.name === "gl",
    },
    [offscreen],
  );
  new ResizeObserver(() => worker?.postMessage({ size: size() })).observe(host);
}

/** Runs once the page has painted and the browser is idle: nothing here may delay the first tap. */
export const whenIdle = (run: () => void) => {
  const idle = () =>
    "requestIdleCallback" in window
      ? requestIdleCallback(run, { timeout: 1500 })
      : setTimeout(run, 200);
  if (document.readyState === "complete") idle();
  else addEventListener("load", idle, { once: true });
};

export function startShell(resume?: { time: number; night: number }) {
  sky.reduced = reduced();
  sky.light = isLight() ? 1 : 0;
  document
    .querySelector("[data-theme-toggle]")
    ?.addEventListener("click", toggleTheme);
  systemLight.addEventListener("change", () =>
    sendSky({ light: isLight() ? 1 : 0 }),
  );
  addEventListener("storage", (e) => {
    if (e.key === "theme" || e.key === null)
      applyTheme(localStorage.getItem("theme") as "light" | "dark" | null);
  });
  supportInterestInvokers();
  prepareCovers(document);
  const page = currentLayer();
  if (page) followPage(page);
  addEventListener("scroll", onScroll, { passive: true });
  // While the page is zoomed in, one finger moves around it, sideways too.
  visualViewport?.addEventListener("resize", () =>
    document.documentElement.toggleAttribute(
      "data-zoomed",
      (visualViewport?.scale ?? 1) > 1.01,
    ),
  );
  top?.addEventListener("click", () => {
    scrollTo({ top: 0, behavior: reduced() ? "instant" : "smooth" });
    currentLayer()?.querySelector("h1")?.focus({ preventScroll: true });
  });
  addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const press = (selector: string) =>
      currentLayer()?.querySelector<HTMLElement>(selector)?.click();
    if (e.key === "Escape" && !document.querySelector(".hint:popover-open"))
      press("[data-back]");
    if (e.key === "ArrowRight") press('[data-step="1"]');
    if (e.key === "ArrowLeft") press('[data-step="-1"]');
  });
  // Back returns to the entry the reader came from, at its scroll position; opened directly, the link goes to the home page.
  document.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = (e.target as Element).closest<HTMLAnchorElement>(
      "a[data-back]",
    );
    if (!link || !("navigation" in window)) return;
    const { currentEntry } = navigation;
    const before = navigation.entries()[(currentEntry?.index ?? 0) - 1];
    if (before?.url && new URL(before.url).pathname === link.pathname) {
      e.preventDefault();
      navigation.back();
    }
  });
  performance.mark("lab-ready");
  if (resume) startSky(resume);
  else whenIdle(() => startSky());
}
