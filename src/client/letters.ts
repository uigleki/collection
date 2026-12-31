import { chosen } from "./lab.ts";
import type { Way } from "./travel.ts";

/**
 * A line of text goes from one place to another, letter for letter. Where it has one row in the overview and more in the list, every row goes its own way.
 * Returns what flies, standing in the list, over `to`, whose own text is to be hidden meanwhile.
 */
function letters(from: HTMLElement, to: HTMLElement, line = to) {
  /** Every character with its place, in the order of reading. */
  const places = (el: HTMLElement) => {
    const range = document.createRange();
    const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const all: { node: Text; at: number; box: DOMRect }[] = [];
    for (let node = texts.nextNode(); node; node = texts.nextNode())
      for (let at = 0; at < (node as Text).length; at++) {
        range.setStart(node, at);
        range.setEnd(node, at + 1);
        all.push({
          node: node as Text,
          at,
          box: range.getBoundingClientRect(),
        });
      }
    return all;
  };
  const there = places(from);
  const here = places(to);
  const base = line.getBoundingClientRect();
  const high = (el: HTMLElement) =>
    Number.parseFloat(getComputedStyle(el).fontSize);
  const size = high(from) / high(to);
  const rows: (typeof here)[] = [];
  for (const one of here) {
    const row = rows.at(-1);
    const last = row?.at(-1);
    if (row && last && one.box.top < last.box.bottom - 4) row.push(one);
    else rows.push([one]);
  }
  let n = 0;
  return rows.flatMap((row) => {
    const index = n;
    n += row.length;
    const [first, last] = [row[0], row.at(-1)];
    const start = there[index];
    if (!first || !last || !start) return [];
    const range = document.createRange();
    range.setStart(first.node, first.at);
    range.setEnd(last.node, last.at + 1);
    const el = document.createElement("span");
    el.className = "flying";
    el.setAttribute("aria-hidden", "true");
    // A row that begins inside a span does not take that span along by itself.
    const wrap = first.node.parentElement;
    if (wrap !== line && wrap === last.node.parentElement && wrap) {
      const copy = wrap.cloneNode() as HTMLElement;
      copy.append(range.cloneContents());
      el.append(copy);
    } else el.append(range.cloneContents());
    const y = Math.min(...row.map(({ box }) => box.top)) - base.top;
    el.style.left = `${first.box.left - base.left}px`;
    el.style.top = `${y}px`;
    line.append(el);
    if (line !== to) {
      // It stands where its letters are, whatever the height of its line.
      const own = places(el)[0]?.box;
      if (own) {
        el.style.left = `${2 * first.box.left - base.left - own.left}px`;
        el.style.top = `${y + first.box.top - own.top}px`;
      }
    }
    return [
      {
        el,
        x: start.box.left - first.box.left,
        y: start.box.top - first.box.top,
        size,
      },
    ];
  });
}

/** What flies of a song's line, between its link in the overview and its place in the list, which is `far` further down the screen. */
export function songFlyers(
  link: HTMLElement,
  line: HTMLElement,
  far: number,
): Pick<Way, "flyers" | "turned" | "done"> {
  const all = chosen("list")
    ? [".artist", ".title"].flatMap((part) => {
        const from = link.querySelector<HTMLElement>(part);
        const to = line.querySelector<HTMLElement>(part);
        return from && to ? letters(from, to, line) : [];
      })
    : letters(link, line);
  line.style.visibility = "hidden";
  // It may have the keyboard's focus, which nothing hidden can keep.
  link.style.opacity = "0";
  const colored = (on: boolean) => {
    for (const { el } of all) el.toggleAttribute("data-colored", on);
    // Without this the browser would see only where it ends, and nothing would change on the way.
    void all[0]?.el.offsetWidth;
  };
  return {
    flyers: all.map((one) => ({ ...one, y: one.y + far })),
    turned(goal) {
      colored(!goal);
      colored(goal === 1);
    },
    done() {
      for (const { el } of all) el.remove();
      line.style.visibility = "";
      link.style.opacity = "";
    },
  };
}
