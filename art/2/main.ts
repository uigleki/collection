/** Direction 2: the wall. */
import { start } from "../engine.ts";

start({
  camera: true,
  form: (home, [top, bottom]) => ({
    clipPath: `inset(${(top * home * 100).toFixed(3)}% 0 ${(bottom * home * 100).toFixed(3)}% 0 round ${(0.2 * home).toFixed(3)}rem)`,
  }),
});

// One kind of work steps forward, the others step back.
document.addEventListener("click", (e) => {
  const button = (e.target as Element).closest<HTMLElement>("[data-filter]");
  const home = button?.closest("[data-home]");
  if (!button || !home) return;
  const on = button.getAttribute("aria-pressed") !== "true";
  for (const b of home.querySelectorAll("[data-filter]"))
    b.setAttribute("aria-pressed", String(on && b === button));
  for (const li of home.querySelectorAll<HTMLElement>("[data-kind]"))
    li.style.opacity =
      on && li.dataset.kind !== button.dataset.filter ? "0.14" : "";
});
