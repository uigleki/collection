// Runs in the head of every page of the prototype, before the first paint.
try {
  const t = localStorage.getItem("theme");
  if (t === "light" || t === "dark") {
    document.documentElement.dataset.theme = t;
    for (const m of document.querySelectorAll('meta[name="theme-color"]'))
      m.media = m.dataset.theme === t ? "all" : "not all";
  }
} catch {}
// Where the browser loads the page, its own transition carries the cover across: name the one cover both pages have.
{
  const slug = (url) => new URL(url).pathname.match(/works\/([^/]+)$/)?.[1];
  let named;
  const name = (event, other) => {
    if (!event.viewTransition || !other) return;
    const el = document.querySelector(
      `[data-layer]:not([data-out]) [data-cover="${slug(location.href) ?? slug(other)}"]`,
    );
    if (!el) return;
    const { viewTransition } = event;
    named = viewTransition;
    el.style.viewTransitionName = "cover";
    // A page change that starts before this one has ended names the cover again, and keeps it.
    viewTransition.finished.finally(() => {
      if (named === viewTransition) el.style.viewTransitionName = "";
    });
  };
  addEventListener("pageswap", (e) => name(e, e.activation?.entry.url));
  addEventListener("pagereveal", (e) =>
    name(e, window.navigation?.activation?.from?.url),
  );
}
