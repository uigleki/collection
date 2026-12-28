/** What can be pressed, and the two things a visitor can choose. */
import { ground, isDark } from "./ground.ts";
import { currentLayer } from "./screen.ts";

const root = document.documentElement;

/** Kept for the next visit, where that is allowed. */
function keep(name: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(name);
    else localStorage.setItem(name, value);
  } catch {
    // Storage may be forbidden.
  }
}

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
    from = [e.clientX, e.clientY];
    // A finger that lands to scroll presses nothing: like a scroll view, wait until it has rested a moment.
    if (el && e.pointerType === "touch" && !el.matches(".round"))
      setTimeout(() => {
        if (pressed === el) el.dataset.pressed = "";
      }, 70);
    else if (el) el.dataset.pressed = "";
  });
  addEventListener("pointermove", (e) => {
    const [x = 0, y = 0] = from;
    if (pressed && Math.hypot(e.clientX - x, e.clientY - y) > 10) lift();
  });
  addEventListener("pointerup", lift);
  addEventListener("pointercancel", lift);
}

/** The system's theme is followed until the visitor wants the other one. */
function themes() {
  const system = matchMedia("(prefers-color-scheme: dark)");
  const button = (e: Event) =>
    (e.target as Element).closest?.("[data-theme-toggle]");
  // The other lights set out as soon as the button is touched, so they are there when it is let go.
  addEventListener("pointerdown", (e) => {
    if (button(e)) ground.load(!isDark()).catch(() => {});
  });
  addEventListener("click", (e) => {
    if (!button(e)) return;
    const dark = !isDark();
    const own = dark !== system.matches;
    const name = dark ? "dark" : "light";
    if (own) root.dataset.theme = name;
    else delete root.dataset.theme;
    keep("theme", own ? name : null);
    for (const m of document.querySelectorAll<HTMLMetaElement>(
      'meta[name="theme-color"]',
    )) {
      const { theme } = m.dataset;
      if (!own) m.media = `(prefers-color-scheme: ${theme})`;
      else m.media = theme === name ? "all" : "not all";
    }
    ground.theme();
  });
}

/** Where the reader was when that was last asked. */
let last = 0;
/** The way to the start of the home page is only there for who turns back; the way back from a page is there from the beginning. */
const before = () =>
  currentLayer()?.querySelector("[data-back]") ? "back" : "on";
/**
 * What lies over the text makes room while the reader goes on, also at the end of the page, and is there as soon as they turn back.
 */
function reading() {
  last = scrollY;
  const look = () => {
    const end = root.scrollHeight - innerHeight;
    // A page that is pulled past its end springs back, and nobody turned back.
    const y = Math.min(scrollY, end);
    if (y > 40 && Math.abs(y - last) < 6) return;
    // While the page loads, the browser returns to where the reader left it.
    const own = document.readyState === "complete";
    if (y <= 40) delete root.dataset.reading;
    else root.dataset.reading = !own ? before() : y > last ? "on" : "back";
    last = y;
  };
  addEventListener("scroll", look, { passive: true });
}

/** Tells a screen reader whether what the button pauses is paused. */
function tellPaused(page: ParentNode) {
  for (const button of page.querySelectorAll("[data-motion]"))
    button.setAttribute("aria-pressed", String("paused" in root.dataset));
}

/** This page is the current one now, scrolled to where it is shown. */
export function arrived(page: HTMLElement) {
  tellPaused(page);
  last = scrollY;
  if (last <= 40) delete root.dataset.reading;
  else root.dataset.reading = before();
}

/** `pause` stops and starts what moves without being asked to. */
export function controls(pause: (on: boolean) => void) {
  presses();
  themes();
  reading();
  addEventListener("click", (e) => {
    if (!(e.target as Element).closest("[data-motion]")) return;
    const on = root.toggleAttribute("data-paused");
    keep("motion", on ? "off" : null);
    tellPaused(document);
    pause(on);
  });
  addEventListener("keydown", (e) => {
    if (e.defaultPrevented) return;
    // With Shift the arrow keys select text.
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const press = (selector: string) =>
      currentLayer()?.querySelector<HTMLElement>(selector)?.click();
    if (e.key === "Escape") press("[data-back]");
    if (e.key === "ArrowRight") press('[data-step="1"]');
    if (e.key === "ArrowLeft") press('[data-step="-1"]');
  });
}
