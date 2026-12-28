/**
 * A line of text goes from one place to another, letter for letter. Where it has one row in the overview and more in the list, every row goes its own way.
 * Returns what flies, standing in the list, over `to`, whose own text is to be hidden meanwhile.
 */
export function letters(from: HTMLElement, to: HTMLElement) {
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
  const base = to.getBoundingClientRect();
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
    if (wrap !== to && wrap === last.node.parentElement && wrap) {
      const copy = wrap.cloneNode() as HTMLElement;
      copy.append(range.cloneContents());
      el.append(copy);
    } else el.append(range.cloneContents());
    const y = Math.min(...row.map(({ box }) => box.top)) - base.top;
    el.style.left = `${first.box.left - base.left}px`;
    el.style.top = `${y}px`;
    to.append(el);
    return [
      {
        el,
        x: start.box.left - first.box.left,
        y: start.box.top - first.box.top,
        size: 1,
      },
    ];
  });
}
