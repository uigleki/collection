import type { Way } from "./travel.ts";

/** Where every character of a name is, which is a single run of text, in the order of reading. */
function places(el: HTMLElement) {
  const text = el.firstChild as Text;
  const range = document.createRange();
  return Array.from({ length: text.length }, (_, at) => {
    range.setStart(text, at);
    range.setEnd(text, at + 1);
    return { at, box: range.getBoundingClientRect() };
  });
}

/**
 * A name goes from one place to another, letter for letter, and takes on the size it has there. Where it has one row in the overview and more in the list, every row goes its own way.
 * Returns what flies, standing in the list, over `to`, a part of `line`, whose own text is to be hidden meanwhile.
 */
function letters(from: HTMLElement, to: HTMLElement, line: HTMLElement) {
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
  return rows.flatMap((row) => {
    const [first] = row;
    const start = first && there[first.at];
    if (!start) return [];
    const el = document.createElement("span");
    el.className = "flying";
    el.setAttribute("aria-hidden", "true");
    const copy = to.cloneNode() as HTMLElement;
    copy.textContent = (to.textContent ?? "").slice(
      first.at,
      first.at + row.length,
    );
    el.append(copy);
    el.style.left = `${first.box.left - base.left}px`;
    el.style.top = `${first.box.top - base.top}px`;
    line.append(el);
    // Its letters stand lower in it than its edge, as much as its line is higher than they are.
    const own = places(copy)[0]?.box.top ?? first.box.top;
    el.style.top = `${2 * first.box.top - own - base.top}px`;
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

/** A song's name flies between its link in the overview and its place in the list, which is `far` further down the screen. */
export function songFlyers(
  link: HTMLElement,
  line: HTMLElement,
  far: number,
): Pick<Way, "flyers" | "beside" | "done"> | null {
  const from = link.querySelector<HTMLElement>(".title");
  const to = line.querySelector<HTMLElement>(".title");
  const artist = line.querySelector<HTMLElement>(".artist");
  if (!from || !to || !artist) return null;
  const all = letters(from, to, line);
  from.style.visibility = to.style.visibility = "hidden";
  return {
    flyers: all.map((one) => ({ ...one, y: one.y + far })),
    // The artist stands before the name in the overview and behind it in the list.
    beside: [link, artist],
    done() {
      for (const { el } of all) el.remove();
      from.style.visibility = to.style.visibility = "";
    },
  };
}
