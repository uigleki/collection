/**
 * The songs' lines drift past, each on the row of its own song. When the row comes up to where it is read, its line goes home under the title, from the speed it has; scrolled back down, it sets off again.
 * It is the row's place that starts this, not the scroll that drives it: nothing stops halfway when the finger stops.
 */
import { reduced } from "../../lab/page.ts";
import { Glide } from "./glide.ts";

const PACES = [-34, -52, -26, -44, -30, -58, -38];

export function songs(home: HTMLElement) {
  if (reduced()) return { stop() {}, start() {} };
  const lines = [...home.querySelectorAll<HTMLElement>(".music li")].map(
    (row, i) => {
      const el = row.querySelector("em") as HTMLElement;
      return {
        row,
        el,
        glide: new Glide(el),
        pace: PACES[i % PACES.length] ?? -40,
        /** Where on its way each line is when it first comes on the screen: spread out, never in step. */
        phase: (i * 0.382) % 1,
        state: "off" as "off" | "adrift" | "home",
      };
    },
  );
  type Line = (typeof lines)[number];
  const of = new Map(lines.map((l) => [l.row as Element, l]));
  const loop = (l: Line): [number, number] => {
    const left =
      l.row.offsetLeft +
      l.el.offsetLeft -
      (l.el.offsetParent === l.row ? 0 : l.row.offsetLeft);
    return [innerWidth - left + 24, -left - l.el.offsetWidth - 24];
  };
  const adrift = (l: Line) => {
    const [from, to] = loop(l);
    if (l.state === "off") l.glide.place(from + (to - from) * l.phase);
    l.state = "adrift";
    l.glide.coast(l.pace, [from, to]);
  };
  const near = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        const l = of.get(target);
        if (!l || l.state === "home") continue;
        if (isIntersecting) adrift(l);
        else if (l.state === "adrift") {
          l.glide.still();
        }
      }
    },
    { rootMargin: "20% 0px 20% 0px" },
  );
  const read = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        const l = of.get(target);
        if (!l) continue;
        if (isIntersecting && l.state !== "home") {
          l.state = "home";
          l.glide.spring(0, 6.5 + (l.phase - 0.5) * 2);
        } else if (!isIntersecting && l.state === "home") adrift(l);
      }
    },
    { rootMargin: "100000px 0px -42% 0px" },
  );
  return {
    start() {
      for (const l of lines) {
        near.observe(l.row);
        read.observe(l.row);
      }
    },
    stop() {
      near.disconnect();
      read.disconnect();
      for (const l of lines) l.glide.still();
    },
  };
}
