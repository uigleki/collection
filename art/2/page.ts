/** Direction 2: the whole collection on one wall, seen at a glance. */
import {
  collection,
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
  review,
  stepLinks,
  whyPage,
} from "../content.ts";

/** Fourteen works fill four by five exactly when two of them take four cells each. */
const LARGE = new Set(["bakemonogatari", "to-the-moon"]);

export function pages(context: Context): ArtPage[] {
  const { base } = context;
  const cells = sections
    .flatMap((s) => s.entries.map((entry) => ({ s, entry })))
    .map(
      ({ s, entry }) =>
        `<li data-kind="${esc(s.name)}"${LARGE.has(entry.work.slug) ? ' class="large"' : ""}><a href="${base}works/${entry.work.slug}" aria-label="${esc(entry.work.title)}" data-window>${cover(entry, context, { sizes: LARGE.has(entry.work.slug) ? "min(50vw, 24rem)" : "min(25vw, 12rem)", eager: true })}</a></li>`,
    )
    .join("");
  const kinds = sections
    .map(
      (s) =>
        `<button type="button" data-filter="${esc(s.name)}" aria-pressed="false">${esc(s.name)}<sup>${s.entries.length}</sup></button>`,
    )
    .join("");
  const songs = collection.music
    .map(
      (t) =>
        `<li><span${lang(t.lang)}>${esc(t.title)}</span><small${lang(t.artistLang)}>${esc(t.artist)}</small><em>${esc(t.subtitle)}</em></li>`,
    )
    .join("");
  return [
    {
      path: "",
      title: "Perfect Collection",
      fonts: ["500", "400"],
      html: `<main id="main" class="home" data-home><div data-camera><section class="first"><header><h1 tabindex="-1">Perfect Collection</h1><p>${esc(tagline)}</p><div class="kinds">${kinds}</div></header><ul class="wall">${cells}</ul></section>
<section class="finger"><p>${esc(why.meta.description)}</p><a class="link" href="${base}why">Why these works</a></section>
<section class="music"><h2>Music<sup>${collection.music.length}</sup></h2><ol>${songs}</ol></section>
<section class="end"><p>The beauty you were born to experience?</p><h2>You've found it.</h2><footer>${esc(why.meta.footer)}</footer></section></div></main>`,
    },
    ...entries.map(
      (entry, i): ArtPage => ({
        path: `works/${entry.work.slug}`,
        title: `${entry.work.title} — Perfect Collection`,
        fonts: ["500", "400", ...(entry.work.lang ? ["jp"] : [])],
        html: `<main id="main" class="work" data-work="${entry.work.slug}" style="--accent:${entry.work.accent}"><div data-body>${backLink(base)}</div><div data-slide class="sheet"><div class="stand" data-sticky>${cover(entry, context, { sizes: "(width >= 56rem) 50vw, 100vw", eager: true })}</div><article data-body><p class="kind enter">${esc(entry.label.replace(/ \d+$/, ""))}</p><h1 tabindex="-1" class="enter" style="--i:1"${lang(entry.work.lang)}>${esc(entry.work.title)}</h1><p class="subtitle enter" style="--i:2">${esc(entry.work.subtitle)}</p><div class="review enter" style="--i:3">${review(entry)}</div>${stepLinks(i, base)}</article></div></main>`,
      }),
    ),
    whyPage(base, ["500", "400"]),
  ];
}
