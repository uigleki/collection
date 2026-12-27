/** Direction H: one light runs down an ordinary page, and every row of works gives it its colors. */
import {
  collection,
  entries,
  esc,
  lang,
  sections,
  why,
} from "../../lab/pages.ts";
import {
  type ArtPage,
  backLink,
  type Context,
  cover,
  review,
  stepLinks,
  whyPage,
} from "../content.ts";

const FONTS = ["300", "400"];

export function pages(context: Context): ArtPage[] {
  const { base } = context;
  const shelves = sections
    .map(
      (s, n) =>
        `<section class="shelf"><h2>${esc(s.name)}</h2><ol>${s.entries
          .map(
            (entry) =>
              `<li><i class="light" data-glow="${entry.work.slug}" aria-hidden="true"></i><a href="${base}works/${entry.work.slug}"><span class="window" data-window>${cover(entry, context, { sizes: "(width >= 80rem) 19rem, (width >= 48rem) 30vw, 45vw", eager: n === 0 })}</span><strong${lang(entry.work.lang)}>${esc(entry.work.title)}</strong><span class="line">${esc(entry.work.subtitle)}</span></a></li>`,
          )
          .join("")}</ol></section>`,
    )
    .join("");
  // The row at the top and the songs' lines are there three times over, so that they can drift for ever. Everything in them stands in the page again, in order, so a screen reader skips them.
  const thrice = (html: string) => `<div data-track>${html.repeat(3)}</div>`;
  const row = `<div class="row" data-again aria-hidden="true">${thrice(
    entries
      .map(
        (entry) =>
          `<a tabindex="-1" href="${base}works/${entry.work.slug}">${cover(entry, context, { sizes: "(width >= 48rem) 20rem, 52vw" })}</a>`,
      )
      .join(""),
  )}</div>`;
  const LANES = 6;
  const lanes = Array.from(
    { length: LANES },
    (_, lane) =>
      `<div class="lane" data-lane="${lane}">${thrice(
        collection.music
          .filter((_, i) => i % LANES === lane)
          .map((t) => `<span>${esc(t.subtitle)}</span>`)
          .join(""),
      )}</div>`,
  ).join("");
  const songs = collection.music
    .map(
      (t) =>
        `<li><span${lang(t.lang)}>${esc(t.title)}</span> <small${lang(t.artistLang)}>${esc(t.artist)}</small><em>${esc(t.subtitle)}</em></li>`,
    )
    .join("");
  return [
    {
      path: "",
      title: "Perfect Collection",
      fonts: FONTS,
      html: `<main id="main" class="home" data-home><div data-camera><header class="first"><h1 tabindex="-1">Perfect Collection</h1><p>If we're here to experience beauty, what beauty is worth our finite time?</p></header>${row}${shelves}<section class="music"><h2>Music</h2><div class="lines" aria-hidden="true">${lanes}</div><ol>${songs}</ol></section><section class="end"><p>${esc(why.meta.description)}</p><a href="${base}why">Why these works</a></section></div></main>`,
    },
    ...entries.map(
      (entry, i): ArtPage => ({
        path: `works/${entry.work.slug}`,
        title: `${entry.work.title} — Perfect Collection`,
        fonts: FONTS,
        html: `<main id="main" class="work" data-work="${entry.work.slug}"><div data-body>${backLink(base)}</div><div data-slide class="sheet"><div class="stand" data-sticky><i class="shade" data-body></i>${cover(entry, context, { sizes: "(width >= 56rem) 26rem, 88vw", eager: true })}</div><article data-body><h1 tabindex="-1" class="enter"${lang(entry.work.lang)}>${esc(entry.work.title)}</h1><p class="subtitle enter" style="--i:1">${esc(entry.work.subtitle)}</p><div class="review enter" style="--i:2">${review(entry)}</div><div class="enter" style="--i:3">${stepLinks(i, base)}</div></article></div></main>`,
      }),
    ),
    whyPage(base, FONTS),
  ];
}
