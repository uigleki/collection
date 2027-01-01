/** TEMPORARY, never to be merged: the reader compares how dark the ground under the shortcuts may be. */
import { ground } from "./ground.ts";

const DEPTHS = [
  ["现在", "essay-2-now"],
  ["浅一点", "essay-2-a"],
  ["再浅", "essay-2"],
  ["最浅", "essay-2-c"],
] as const;

export function compare(essay: HTMLElement) {
  const part = essay.querySelector<HTMLElement>('[data-ground="essay-2"]');
  if (!part || essay.querySelector("[data-compare]")) return;
  const bar = document.createElement("div");
  bar.dataset.compare = "";
  bar.lang = "zh-Hans";
  bar.style.cssText =
    "position:fixed;z-index:9;left:50%;bottom:1.25rem;translate:-50%;display:flex;padding:.25rem;border-radius:2rem;background:var(--ink);color:var(--paper);white-space:nowrap";
  const buttons = DEPTHS.map(([name, key]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.style.cssText =
      "padding:.6rem .95rem;border-radius:2rem;font:inherit;color:inherit";
    button.addEventListener("click", () => {
      part.dataset.ground = key;
      const { top, bottom } = part.getBoundingClientRect();
      if (top > innerHeight * 0.5 || bottom < innerHeight * 0.6)
        part.querySelector(".pair")?.scrollIntoView({ block: "center" });
      ground.to(key);
      mark();
    });
    return { button, key };
  });
  const mark = () => {
    for (const { button, key } of buttons) {
      const on = part.dataset.ground === key;
      button.setAttribute("aria-pressed", String(on));
      button.style.background = on ? "var(--paper)" : "";
      button.style.color = on ? "var(--ink)" : "";
    }
  };
  mark();
  bar.append(...buttons.map(({ button }) => button));
  essay.querySelector("main")?.append(bar);
}
