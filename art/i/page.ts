/** Direction I: the covers that drift past at the top are the list below. Scrolling lays them down one by one, each in its own place. */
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
/** The same width on both pages, so that both show the same file and nothing has to be decoded while a cover flies. */
const SIZES = "(width >= 56rem) 24rem, 70vw";

export function pages(context: Context): ArtPage[] {
  const { base } = context;
  const count = entries.length;
  const kinds = new Map(sections.map((s) => [s.entries[0], s.name]));
  const works = entries
    .map((entry, n) => {
      const kind = kinds.get(entry);
      const { work } = entry;
      return `<li style="--n:${n};--x:${n > count / 2 ? n - count : n}"><div class="mover" data-mover>${kind ? `<h2>${esc(kind)}</h2>` : ""}<a data-with href="${base}works/${work.slug}">${cover(entry, context, { sizes: SIZES, eager: n < 2 || n === count - 1 })}<span class="words" data-words><strong${lang(work.lang)}>${esc(work.title)}</strong><span class="line">${esc(work.subtitle)}</span></span></a></div></li>`;
    })
    .join("");
  const sky = [
    '<i class="dawn"></i>',
    ...entries.map((_, n) => `<i data-sky="${n + 1}"></i>`),
    '<i class="dusk"></i>',
  ].join("");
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
      html: `<main id="main" class="home" data-home style="--count:${count}"><div data-camera><header class="first"><h1 tabindex="-1">Perfect Collection</h1><p>If we're here to experience beauty, what beauty is worth our finite time?</p></header><div class="flow"><div class="sky" aria-hidden="true">${sky}</div><ol class="works">${works}</ol></div><section class="music"><h2>Music</h2><ol>${songs}</ol></section><section class="end"><p>${esc(why.meta.description)}</p><a href="${base}why">Why these works</a></section></div></main>`,
    },
    ...entries.map(
      (entry, i): ArtPage => ({
        path: `works/${entry.work.slug}`,
        title: `${entry.work.title} — Perfect Collection`,
        fonts: FONTS,
        html: `<main id="main" class="work" data-work="${entry.work.slug}"><div data-body>${backLink(base)}</div><div data-slide class="sheet" data-with><div class="stand" data-sticky><i class="shade" data-body></i>${cover(entry, context, { sizes: SIZES, eager: true })}</div><div class="place"><div class="words" data-words><h1 tabindex="-1"${lang(entry.work.lang)}>${esc(entry.work.title)}</h1><p class="line">${esc(entry.work.subtitle)}</p></div></div><article data-body><div class="review enter">${review(entry)}</div><div class="enter" style="--i:1">${stepLinks(i, base)}</div></article></div></main>`,
      }),
    ),
    whyPage(base, FONTS),
  ];
}
