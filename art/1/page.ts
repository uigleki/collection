/** Direction 1: a dark room with one work in it at a time. The work is the only light. */
import { collection, entries, esc, lang, why } from "../../lab/pages.ts";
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

const SIZES = "min(78vw, 24rem)";

export function pages(context: Context): ArtPage[] {
  const { base } = context;
  const cards = entries.map(
    (entry) =>
      `<li class="card" data-slug="${entry.work.slug}"><a href="${base}works/${entry.work.slug}" aria-label="${esc(entry.work.title)}">${cover(entry, context, { sizes: SIZES })}<span class="words">${metaOf(entry.work.slug) ? `<strong${lang(entry.work.lang)}>${esc(entry.work.title)}</strong>` : ""}<em>${esc(entry.work.subtitle)}</em></span></a></li>`,
  );
  const songs = collection.music
    .map(
      (t) =>
        `<li><span${lang(t.lang)}>${esc(t.title)}</span><small${lang(t.artistLang)}>${esc(t.artist)}</small><em>${esc(t.subtitle)}</em></li>`,
    )
    .join("");
  const ticks = [
    "<i></i>",
    ...entries.map((e) => `<i style="--accent:${e.work.accent}"></i>`),
    "<i></i><i></i><i></i>",
  ].join("");
  const home: ArtPage = {
    path: "",
    title: "Perfect Collection",
    fonts: ["300", "400i", "jpLight"],
    html: `<main id="main" class="home" data-home><ul class="deck" data-deck>
<li class="card text intro"><div><h1 tabindex="-1">Perfect<br/>Collection</h1><p>If we're here to experience beauty, what beauty is worth our finite time?</p></div></li>
${cards.join("\n")}
<li class="card text finger"><div><p>${esc(why.meta.description)}</p><a class="pill" href="${base}why">Why these works</a></div></li>
<li class="card music"><div><h2>Music</h2><ol tabindex="0" aria-label="Music">${songs}</ol></div></li>
<li class="card text end"><div><p>The beauty you were born to experience?</p><h2>You've found it.</h2><footer>${esc(why.meta.footer)}</footer></div></li>
</ul><div class="scrub" data-scrub aria-hidden="true">${ticks}</div></main>`,
  };
  return [
    home,
    ...entries.map(
      (entry, i): ArtPage => ({
        path: `works/${entry.work.slug}`,
        title: `${entry.work.title} — Perfect Collection`,
        fonts: [entry.work.lang ? "jpLight" : "300", "400", "400i", "500"],
        html: `<main id="main" class="work" data-work="${entry.work.slug}" style="--accent:${entry.work.accent}"><div data-body>${backLink(base)}</div><div data-slide class="sheet"><div class="stand" data-sticky>${cover(entry, context, { sizes: SIZES, eager: true })}</div><article data-body><h1 tabindex="-1" class="enter"${lang(entry.work.lang)}>${esc(entry.work.title)}</h1><p class="subtitle enter" style="--i:1">${esc(entry.work.subtitle)}</p><div class="review enter" style="--i:2">${review(entry)}</div>${stepLinks(i, base)}</article></div></main>`,
      }),
    ),
    whyPage(base, ["300", "400", "500"]),
  ];
}
