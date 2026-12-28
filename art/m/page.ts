/** Direction M: direction L on a ground that flows, from the first line to the last. */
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
  art,
  backLink,
  type Context,
  cover,
  ratioOf,
  review,
  stepLinks,
  whyPage,
} from "../content.ts";

const FONTS = ["300", "400"];
/** The same everywhere, so that the same file is shown and nothing has to be decoded while a cover flies. */
const SIZES = "(width >= 48rem) 22vw, 56vw";
/** Rows of songs in the overview. */
const ROWS = 6;

type Track = (typeof collection.music)[number];
export const name = (t: Track) => `${t.artist} - ${t.title}`;
export const tracks = collection.music;
/** Said the same way in the overview and in the list: it is the same line that goes from one to the other. */
const label = (t: Track) =>
  `<span class="artist"${lang(t.artistLang)}>${esc(t.artist)}</span> - <span${lang(t.lang)}>${esc(t.title)}</span>`;

export function pages(context: Context): ArtPage[] {
  const { base } = context;
  const kinds = new Map(sections.map((s) => [s.entries[0], s.name]));
  const covers = entries
    .map(
      (entry) =>
        `<li><a href="#${entry.work.slug}" aria-label="${esc(entry.work.title)}"${lang(entry.work.lang)}><span class="box" style="--ratio:${ratioOf(entry.work.slug).toFixed(4)};--accent:${entry.work.accent}"><span class="cover">${art(entry, context, { sizes: SIZES, eager: true })}</span></span></a></li>`,
    )
    .join("");
  const works = entries
    .map((entry) => {
      const kind = kinds.get(entry);
      const { work } = entry;
      return `<li id="${work.slug}">${kind ? `<h2>${esc(kind)}</h2>` : ""}<a data-with href="${base}works/${work.slug}"><span class="mover" data-mover>${cover(entry, context, { sizes: SIZES, eager: true })}</span><span class="place"><span class="words" data-words><strong${lang(work.lang)}>${esc(work.title)}</strong><span class="line">${esc(work.subtitle)}</span></span></span></a></li>`;
    })
    .join("");
  const numbered = tracks.map((track, n) => ({ track, n }));
  const rows = Array.from({ length: ROWS }, (_, r) => {
    // One after the other along a row, so that the rows begin with different artists.
    const own = numbered.filter(
      ({ n }) => Math.floor((n * ROWS) / tracks.length) === r,
    );
    return `<ul>${own.map(({ track, n }) => `<li><a href="#song-${n + 1}">${label(track)}</a></li>`).join("")}</ul>`;
  }).join("");
  const songs = numbered
    .map(
      ({ track, n }) =>
        `<li id="song-${n + 1}"><p class="song">${label(track)}</p><em>${esc(track.subtitle)}</em></li>`,
    )
    .join("");
  return [
    {
      path: "",
      title: "Perfect Collection",
      fonts: FONTS,
      html: `<main id="main" class="home" data-home><div data-camera><div class="overview"><header class="first"><h1 tabindex="-1">Perfect Collection</h1><p>If we're here to experience beauty, what beauty is worth our finite time?</p></header><nav aria-label="Everything here"><ul class="covers">${covers}</ul><div class="titles">${rows}</div></nav></div><div class="list"><ol class="works">${works}</ol><section class="music" aria-label="Music"><h2>Music</h2><ol class="songs">${songs}</ol></section><section class="end" data-end><p>${esc(why.meta.description)}</p><a href="${base}why">Why these works</a></section></div></div></main>`,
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
