// In the head of every page, before anything is painted.
const root = document.documentElement;
try {
  const { theme, motion } = localStorage;
  if (theme === "light" || theme === "dark") {
    root.dataset.theme = theme;
    for (const m of document.querySelectorAll('meta[name="theme-color"]'))
      m.media = m.dataset.theme === theme ? "all" : "not all";
  }
  if (motion === "off") root.dataset.paused = "";
} catch {
  // Storage may be forbidden.
}
// A tap before the main script has run is kept for it: its page is here already and only has to be shown. Should the script be long in coming, the browser goes there by itself.
{
  const early = (e) => {
    if (root.dataset.ready !== undefined || !window.navigation) return;
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest("a");
    if (!link || link.origin !== location.origin) return;
    e.preventDefault();
    let timer;
    const go = () => {
      clearTimeout(timer);
      removeEventListener("ready", go);
      removeEventListener("click", early);
      link.click();
    };
    timer = setTimeout(go, 900);
    addEventListener("ready", go);
  };
  addEventListener("click", early);
}
// Where the browser loads the page, its own transition carries the cover across: name the one cover both pages have.
{
  const slug = (url) => new URL(url).pathname.match(/works\/([^/]+)$/)?.[1];
  let latest;
  const name = (event, other) => {
    const { viewTransition } = event;
    if (!viewTransition || !other) return;
    const of = slug(location.href) ?? slug(other);
    const cover = document.querySelector(
      `[data-layer]:not([data-out]) [data-cover="${of}"]`,
    );
    if (!cover) return;
    latest = viewTransition;
    cover.style.viewTransitionName = "cover";
    // A change of page that starts before this one has ended names the cover again, and keeps it.
    viewTransition.finished.finally(() => {
      if (latest === viewTransition) cover.style.viewTransitionName = "";
    });
  };
  addEventListener("pageswap", (e) => {
    name(e, e.activation?.entry.url);
    try {
      sessionStorage.from = location.href;
    } catch {
      // Storage may be forbidden.
    }
  });
  addEventListener("pagereveal", (e) => {
    try {
      // Not the referrer: a page the reader goes back to still has its first one.
      name(e, sessionStorage.from);
    } catch {
      // Storage may be forbidden.
    }
  });
}
