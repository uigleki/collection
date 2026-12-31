/** For comparing looks: `?lab` shows a bar to change them with. Not for the real site. */
const LOOKS = {
  list: ["now", "1", "2", "3"],
  moon: ["now", "1", "2", "3"],
  why: ["now", "1", "2"],
};
type Name = keyof typeof LOOKS;
const NAMES: Record<Name, string> = {
  list: "歌单",
  moon: "月亮",
  why: "Why",
};
/** What Ray has chosen already. */
const CHOSEN: Partial<Record<Name, number>> = { moon: 2 };
const root = document.documentElement;
const asked = new URLSearchParams(location.search);

/** Which look is shown; 0 is how the site is now. */
export const chosen = (name: Name) => Number(root.dataset[name] ?? 0);

function choose(name: Name, look: number) {
  if (look) root.dataset[name] = String(look);
  else delete root.dataset[name];
  sessionStorage.setItem(`lab-${name}`, String(look));
}

if (asked.has("lab")) sessionStorage.setItem("lab", "on");
const on = sessionStorage.getItem("lab") === "on";
if (on && self !== top) root.dataset.framed = "";
if (on)
  for (const name of Object.keys(LOOKS) as Name[])
    choose(
      name,
      Number(
        asked.get(name) ??
          sessionStorage.getItem(`lab-${name}`) ??
          CHOSEN[name] ??
          0,
      ),
    );

/** `&phones=list` (or moon, or why): every look of one thing on phones next to each other, all scrolled to `&at`. */
function phones(name: Name) {
  const row = document.createElement("div");
  row.className = "lab-phones";
  for (const n of LOOKS[name].keys()) {
    const frame = document.createElement("iframe");
    const to = new URLSearchParams(asked);
    to.delete("phones");
    to.set(name, String(n));
    to.set("bare", "");
    frame.src = `${location.pathname}?${to}`;
    row.append(frame);
  }
  document.body.replaceChildren(row);
}

export function lab() {
  if (!on) return;
  if (asked.has("bare")) {
    root.style.visibility = "hidden";
    setTimeout(() => {
      root.style.visibility = "";
    }, 2500);
  }
  const several = asked.get("phones");
  if (several) return phones(several as Name);
  const at = asked.get("at");
  if (at)
    setTimeout(() => {
      const el = /^\d+$/.test(at) ? null : document.querySelector(at);
      scrollTo(
        0,
        el
          ? el.getBoundingClientRect().top + scrollY - innerHeight * 0.16
          : Number(at),
      );
    }, 1200);
  const sheet = new CSSStyleSheet();
  document.adoptedStyleSheets = [sheet];
  if (asked.has("bare")) {
    // Pictures are taken without the bar, and nothing has to be read aloud.
    for (const el of document.querySelectorAll("[data-layer]"))
      el.setAttribute("aria-hidden", "true");
  } else {
    const bar = document.createElement("div");
    bar.className = "lab";
    for (const [name, looks] of Object.entries(LOOKS) as [Name, string[]][]) {
      const group = document.createElement("span");
      group.append(NAMES[name]);
      for (const [n, look] of looks.entries()) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = look === "now" ? "现在" : look;
        button.setAttribute("aria-pressed", String(chosen(name) === n));
        button.addEventListener("click", () => {
          const to = new URLSearchParams(location.search);
          to.set("lab", "");
          to.set(name, String(n));
          location.search = String(to);
        });
        group.append(button);
      }
      bar.append(group);
    }
    const pages = document.createElement("span");
    for (const [name, path] of [
      ["首页", "/"],
      ["Why", "/why"],
      ["Colophon", "/credits"],
    ] as const) {
      const link = document.createElement("a");
      link.href = path;
      link.textContent = name;
      pages.append(link);
    }
    bar.prepend(pages);
    document.body.append(bar);
  }
  if (!asked.has("edit")) return;
  const field = document.createElement("textarea");
  field.className = "lab-edit";
  field.setAttribute("aria-label", "Lab CSS");
  field.addEventListener("input", () => {
    // `!list=1&theme=dark` changes looks, `@1200` scrolls there, `@#id` to an element; the rest is CSS.
    const text = field.value.replace(/^!(\S+)\s*/, (_, looks) => {
      for (const [name, look] of new URLSearchParams(looks))
        if (look === "0") delete root.dataset[name];
        else root.dataset[name] = look;
      dispatchEvent(new Event("lab"));
      scrollBy(0, 1);
      return "";
    });
    // `^3000 #song-14` presses a link to it and holds every animation that many milliseconds later.
    const [, held, link] = text.match(/^\^(\d+) (\S+) /) ?? [];
    if (held && link) {
      const pressed = [
        ...document.querySelectorAll<HTMLElement>(`a[href="${link}"]`),
      ].find((el) => {
        const { left, right } = el.getBoundingClientRect();
        return left >= 0 && right <= innerWidth;
      });
      pressed?.click();
      setTimeout(() => {
        for (const animation of document.getAnimations()) animation.pause();
      }, Number(held));
      return;
    }
    const [, place] = text.match(/^@(\S+)/) ?? [];
    sheet.replaceSync(text.replace(/^@\S+/, ""));
    if (!place) return;
    const el = /^\d+$/.test(place) ? null : document.querySelector(place);
    scrollTo(
      0,
      el
        ? el.getBoundingClientRect().top + scrollY - innerHeight * 0.2
        : Number(place),
    );
  });
  document.body.append(field);
}
