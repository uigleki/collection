/** Six sketches of the collection as an ordinary page, read from top to bottom. They show a design, not a finished site: hardly any script, and the browser changes the pages. */
import {
  collection,
  type Entry,
  entries,
  esc,
  lang,
  sections,
  tagline,
  why,
} from "../../lab/pages.ts";
import {
  type ArtPage,
  backLink,
  type Context,
  cover,
  neighbors,
  review,
  stepLinks,
  whyPage,
} from "../content.ts";

const SIZES = "(width >= 56rem) 28rem, 80vw";
const total = entries.length;
const orderOf = (entry: Entry) => entries.indexOf(entry) + 1;
const title = ({ work }: Entry) =>
  `<span${work.lang && work.title.length > 15 ? ' class="long"' : ""}${lang(work.lang)}>${esc(work.title)}</span>`;

const ending = (base: string) =>
  `<section class="music"><h2>Music</h2><ol>${collection.music
    .map(
      (t) =>
        `<li><span${lang(t.lang)}>${esc(t.title)}</span> <small${lang(t.artistLang)}>${esc(t.artist)}</small><em>${esc(t.subtitle)}</em></li>`,
    )
    .join(
      "",
    )}</ol></section><section class="end"><p>${esc(why.meta.description)}</p><a href="${base}why">Why these works</a></section>`;

const site = (
  { base }: Context,
  fonts: string[],
  home: string,
  work: (entry: Entry, i: number) => string,
): ArtPage[] => [
  {
    path: "",
    title: "Perfect Collection",
    fonts,
    html: `<main id="main" class="home">${home}${ending(base)}</main>`,
  },
  ...entries.map((entry, i) => ({
    path: `works/${entry.work.slug}`,
    title: `${entry.work.title} — Perfect Collection`,
    fonts,
    html: `<main id="main" class="work">${work(entry, i)}</main>`,
  })),
  whyPage(base, fonts),
];

/** A: one light runs down the whole page, and takes the color of the work it passes. */
export const light = (context: Context) => {
  const { base } = context;
  const glow = (entry: Entry) =>
    `<i class="light" data-glow="${entry.work.slug}" style="--accent:${entry.work.accent}" aria-hidden="true"></i>`;
  return site(
    context,
    ["300", "400"],
    `<header class="first"><h1>Perfect Collection</h1><p>If we're here to experience beauty, what beauty is worth our finite time?</p></header>${sections
      .map(
        (s) =>
          `<section><h2>${esc(s.name)}</h2><ol>${s.entries
            .map(
              (entry) =>
                `<li>${glow(entry)}<a href="${base}works/${entry.work.slug}">${cover(entry, context, { sizes: SIZES })}<div class="words"><h3>${title(entry)}</h3><p>${esc(entry.work.subtitle)}</p></div></a></li>`,
            )
            .join("")}</ol></section>`,
      )
      .join("")}`,
    (entry, i) =>
      `${glow(entry)}${backLink(base)}<div class="open">${cover(entry, context, { sizes: SIZES, eager: true })}<article><h1>${title(entry)}</h1><p class="subtitle">${esc(entry.work.subtitle)}</p><div class="review">${review(entry)}</div>${stepLinks(i, base)}</article></div>`,
  );
};

/** B: a book read to its end. Every picture and every word is on one page; a title stays on top until its work is read. */
export const book = (context: Context) => {
  const { base } = context;
  const spread = (entry: Entry, tag: "h1" | "h3") =>
    `<article><header><${tag}><small>${orderOf(entry)}</small>${tag === "h3" ? `<a href="${base}works/${entry.work.slug}">${title(entry)}</a>` : title(entry)}</${tag}></header><div class="picture">${cover(entry, context, { sizes: SIZES, eager: tag === "h1" })}</div><div class="words"><p class="subtitle">${esc(entry.work.subtitle)}</p><div class="review">${review(entry)}</div></div></article>`;
  return site(
    context,
    ["500", "400"],
    `<header class="first"><h1>Perfect Collection</h1><p>${esc(tagline)}</p></header>${sections
      .map(
        (s) =>
          `<section class="chapter"><h2>${esc(s.name)}</h2>${s.entries.map((e) => spread(e, "h3")).join("")}</section>`,
      )
      .join("")}`,
    (entry, i) =>
      `<a class="up" href="${base}">Perfect Collection</a>${spread(entry, "h1")}${stepLinks(i, base)}`,
  );
};

/** Black or white, whichever reads better on this color. */
function inkOn(hex: string) {
  const [r = 0, g = 0, b = 0] = [1, 3, 5]
    .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (luminance + 0.05) / 0.05 > 1.05 / (luminance + 0.05)
    ? "#000"
    : "#fff";
}
/** C: a pile of colored sheets. Each slides over the one before it, whose title stays in sight. */
export const pile = (context: Context) => {
  const { base } = context;
  const color = ({ work }: Entry) =>
    `--accent:${work.accent};--ink:${inkOn(work.accent)}`;
  const strip = (entry: Entry, tag: string) =>
    `<${tag} class="strip">${title(entry)}<small>${orderOf(entry)} / ${total}</small></${tag}>`;
  return site(
    context,
    ["700", "400"],
    `<header class="first"><h1>Perfect Collection</h1><p>If we're here to experience beauty, what beauty is worth our finite time?</p></header>${sections
      .map(
        (s) =>
          `<section class="pile"><h2>${esc(s.name)}</h2><ol>${s.entries
            .map(
              (entry, i) =>
                `<li style="${color(entry)};--n:${i}"><a href="${base}works/${entry.work.slug}">${strip(entry, "h3")}<div class="sheet">${cover(entry, context, { sizes: SIZES })}<p>${esc(entry.work.subtitle)}</p></div></a></li>`,
            )
            .join("")}</ol></section>`,
      )
      .join("")}`,
    (entry, i) => {
      const next = (step: 1 | -1) =>
        neighbors(i)
          .filter((n) => n.step === step)
          .map(
            ({ to }) =>
              `<a class="neighbor" style="${color(to)}" href="${base}works/${to.work.slug}">${strip(to, "span")}</a>`,
          )
          .join("");
      return `<a class="up" href="${base}">Perfect Collection</a>${next(-1)}<article style="${color(entry)}">${strip(entry, "h1")}<div class="sheet">${cover(entry, context, { sizes: SIZES, eager: true })}<div><p>${esc(entry.work.subtitle)}</p><div class="review">${review(entry)}</div></div></div></article>${next(1)}`;
    },
  );
};

/** D: a gallery. One picture to a wall, and its lamp comes on as the reader reaches it. */
export const gallery = (context: Context) => {
  const { base } = context;
  const kindOf = (entry: Entry) =>
    sections.find((s) => s.entries.includes(entry))?.name ?? "";
  const hung = (entry: Entry, eager = false) =>
    `<div class="frame">${cover(entry, context, { sizes: "(width >= 56rem) 26rem, 70vw", eager })}</div>`;
  const label = (entry: Entry, tag: string) =>
    `<${tag}>${title(entry)}</${tag}><p>${esc(entry.work.subtitle)}</p><small>${esc(kindOf(entry))}, ${orderOf(entry)} of ${total}</small>`;
  return site(
    context,
    ["500", "400"],
    `<header class="wall first"><h1>Perfect Collection</h1><p>If we're here to experience beauty, what beauty is worth our finite time?</p></header>${sections
      .map(
        (s) =>
          `<section aria-label="${esc(s.name)}">${s.entries
            .map(
              (entry) =>
                `<a class="wall" href="${base}works/${entry.work.slug}">${hung(entry)}<div class="label">${label(entry, "h2")}</div></a>`,
            )
            .join("")}</section>`,
      )
      .join("")}`,
    (entry, i) =>
      `${backLink(base)}<div class="wall near">${hung(entry, true)}<article><div class="label">${label(entry, "h1")}</div><div class="review">${review(entry)}</div>${stepLinks(i, base)}</article></div>`,
  );
};

/** E: a table of contents that opens where it is touched. A work's address shows the same list with that work open. */
export const contents = (context: Context) => {
  const { base } = context;
  const list = (open?: Entry) =>
    `<header class="first" style="view-transition-name:first"><h1>Perfect Collection</h1><p>${esc(tagline)}</p></header>${sections
      .map(
        (s) =>
          `<section class="kind"><h2 style="view-transition-name:k-${esc(s.name)}">${esc(s.name)}</h2><ol>${s.entries
            .map((entry) => {
              const { slug, accent, subtitle } = entry.work;
              return `<li data-row="${slug}"${entry === open ? " data-open" : ""}><i class="light" data-glow="${slug}" style="--accent:${accent}" aria-hidden="true"></i><a class="title" style="view-transition-name:t-${slug}" href="${base}${entry === open ? "" : `works/${slug}`}"><small>${orderOf(entry)}</small><h3>${title(entry)}</h3></a><div class="thumb" style="view-transition-name:c-${slug}">${cover(entry, context, { sizes: SIZES })}</div><div class="text"><p class="subtitle">${esc(subtitle)}</p><div class="review">${review(entry)}</div></div></li>`;
            })
            .join("")}</ol></section>`,
      )
      .join("")}`;
  return site(
    context,
    ["400", "500"],
    list(),
    (entry) => list(entry) + ending(base),
  );
};

/**
 * G: the contents, with an opening. The covers drift past in a row, and scrolling on puts each beside its title; the songs' lines drift past and settle into the list of songs.
 * Without its script, or with less motion wanted, the page is simply the two lists.
 */
export const opening = (context: Context) => {
  const { base } = context;
  const list = (open?: Entry) =>
    `<header class="first" style="view-transition-name:first"><h1>Perfect Collection</h1><p>If we're here to experience beauty, what beauty is worth our finite time?</p></header>${sections
      .map(
        (s) =>
          `<section class="kind"><h2 style="view-transition-name:k-${esc(s.name)}">${esc(s.name)}</h2><ol>${s.entries
            .map((entry) => {
              const { slug, accent, subtitle } = entry.work;
              return `<li data-row="${slug}"${entry === open ? " data-open" : ""}><i class="light" data-glow="${slug}" style="--accent:${accent}" aria-hidden="true"></i><div class="thumb" style="view-transition-name:c-${slug}">${cover(entry, context, { sizes: "(width >= 56rem) 23rem, 90vw", eager: orderOf(entry) < 6 })}</div><a class="title" style="view-transition-name:t-${slug}" href="${base}${entry === open ? "" : `works/${slug}`}"><small>${orderOf(entry)}</small><h3>${title(entry)}</h3></a><p class="line" style="view-transition-name:l-${slug}">${esc(subtitle)}</p><div class="text"><p class="subtitle">${esc(subtitle)}</p><div class="review">${review(entry)}</div></div></li>`;
            })
            .join("")}</ol></section>`,
      )
      .join("")}`;
  return site(
    context,
    ["400", "500"],
    list(),
    (entry) => list(entry) + ending(base),
  );
};
