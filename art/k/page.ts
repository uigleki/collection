/** Direction K: a wall of drifting covers; each leaves it when the reader comes to its work. */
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
  metaOf,
  review,
  stepLinks,
  whyPage,
} from "../content.ts";

const FONTS = ["300", "400"];
/** The same on both pages, so that both show the same file and nothing has to be decoded while a cover flies. */
const SIZES = "(width >= 48rem) 27vw, 72vw";

/**
 * Every work's lane and place in it: dealt out in turn, so that the first ones are on the screen.
 * Works without art of their own come last in their lanes: the first screen is for pictures.
 */
function lanes(count: number) {
  const places = entries.map((_, n) => [n % count, 0]);
  for (let l = 0; l < count; l++) {
    const lane = entries
      .map((entry, n) => ({ n, bare: metaOf(entry.work.slug) ? 0 : 1 }))
      .filter(({ n }) => n % count === l)
      .sort((a, b) => a.bare - b.bare || a.n - b.n);
    for (const [slot, { n }] of lane.entries()) places[n] = [l, slot];
  }
  return places;
}
const phone = lanes(3);
const desktop = lanes(2);

export function pages(context: Context): ArtPage[] {
  const { base } = context;
  const kinds = new Map(sections.map((s) => [s.entries[0], s.name]));
  const works = entries
    .map((entry, n) => {
      const kind = kinds.get(entry);
      const { work } = entry;
      const [pl, ps] = phone[n] ?? [];
      const [dl, ds] = desktop[n] ?? [];
      return `<li style="--n:${n};--pl:${pl};--ps:${ps};--dl:${dl};--ds:${ds}">${kind ? `<h2 class="late">${esc(kind)}</h2>` : ""}<a data-with href="${base}works/${work.slug}"><span class="mover" data-mover data-place="${pl} ${ps} ${dl} ${ds}">${cover(entry, context, { sizes: SIZES, eager: true })}</span><span class="place"><span class="words late" data-words><strong${lang(work.lang)}>${esc(work.title)}</strong><span class="line">${esc(work.subtitle)}</span></span></span></a></li>`;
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
        `<li><p class="song late"><span${lang(t.lang)}>${esc(t.title)}</span> <small${lang(t.artistLang)}>${esc(t.artist)}</small></p><em data-mover>${esc(t.subtitle)}</em></li>`,
    )
    .join("");
  return [
    {
      path: "",
      title: "Perfect Collection",
      fonts: FONTS,
      html: `<main id="main" class="home" data-home><div data-camera><header class="first"><h1 tabindex="-1">Perfect Collection</h1><p>If we're here to experience beauty, what beauty is worth our finite time?</p></header><div class="wall" aria-hidden="true"></div><div class="flow"><div class="sky" aria-hidden="true">${sky}</div><ol class="works">${works}</ol></div><div class="heard"><section class="music"><h2>Music</h2></section><div class="air" aria-hidden="true"></div><div class="open" aria-hidden="true"></div><ol class="songs" aria-label="Music">${songs}</ol><section class="end"><p>${esc(why.meta.description)}</p><a href="${base}why">Why these works</a></section></div></div><div class="queue" aria-hidden="true"></div></main>`,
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
