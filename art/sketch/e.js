// A sketch of opening a work where it is: the browser moves everything from its old place to its new one.
addEventListener("DOMContentLoaded", () => {
  const rows = [...document.querySelectorAll("[data-row]")];
  const home = document.querySelector(".kind [data-row] .title").href;
  const base = new URL(home.includes("works/") ? ".." : ".", home).pathname;
  const link = (row) => row.querySelector(".title");
  const show = (row, open) => {
    row.toggleAttribute("data-open", open);
    link(row).href = open ? base : `${base}works/${row.dataset.row}`;
  };
  let from = 0;
  const opened = rows.find((r) => "open" in r.dataset);
  if (opened) scrollTo(0, opened.getBoundingClientRect().top + scrollY - 24);
  document.addEventListener("click", (e) => {
    const row = e.target.closest("[data-row]");
    if (!row || !e.target.closest(".title, .thumb")) return;
    e.preventDefault();
    const open = !("open" in row.dataset);
    const change = () => {
      const top = row.getBoundingClientRect().top;
      for (const r of rows) if (r !== row) show(r, false);
      show(row, open);
      const now = row.getBoundingClientRect().top;
      // Open, it comes up to be read. Closed, it goes back to where it was touched.
      const to = open ? Math.min(top, 24) : from || top;
      if (open) from = top;
      scrollBy({ top: now - to, behavior: "instant" });
      history.replaceState(
        null,
        "",
        link(row).pathname === base ? `${base}works/${row.dataset.row}` : base,
      );
    };
    if (
      document.startViewTransition &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      document.startViewTransition(change);
    else change();
  });
});
