/** Direction 3: the title is a window, and the work is behind it. */
import {
  collection,
  type Entry,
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
import { settings } from "./lines.ts";

/** The title in its lines. The words and their order are the title's own. */
function title({ work }: Entry): string {
  const setting = settings[work.slug];
  if (!setting) throw new Error(`art/3: no lines for ${work.title}`);
  const latin = !work.lang;
  const text = setting.wide
    .map((w) => w.lines.map(([t]) => t).join(latin ? " " : ""))
    .join(latin ? " " : "");
  if (text.replace("; ", ";") !== work.title)
    throw new Error(`art/3: the lines spell "${text}", not "${work.title}"`);
  const space = latin && work.slug !== "steins-gate" ? " " : "";
  return setting.wide
    .map(
      (w) =>
        `<span class="wide" style="--em:${w.em}">${w.lines
          .map(
            ([t, em]) =>
              `<span class="narrow" style="--em:${em}">${esc(t)}</span>`,
          )
          .join(space)}</span>`,
    )
    .join(space);
}
/** The title down the side of the cover, as on a book's spine. */
function spine({ work }: Entry): string {
  const lines = settings[work.slug]?.wide.flatMap((w) => w.lines) ?? [];
  const columns =
    work.lang && lines.length > 1 && work.title.length > 12
      ? lines
      : [[work.title, lines.reduce((n, [, em]) => n + em, 0)] as const];
  const longest = Math.max(...columns.map(([, em]) => em));
  return `<h1 tabindex="-1" class="spine"${lang(work.lang)} style="--em:${longest.toFixed(2)};--columns:${columns.length}">${columns.map(([t]) => `<span>${esc(t)}</span>`).join("")}</h1>`;
}

export function pages(context: Context): ArtPage[] {
  const { base } = context;
  const opening = (entry: Entry) => {
    const { work } = entry;
    return `<li><a class="window${work.lang ? " cjk" : ""}" data-window href="${base}works/${work.slug}" aria-label="${esc(work.title)}" style="--accent:${work.accent};--ratio:${ratioOf(work.slug).toFixed(4)}"><span class="pane"><span class="under">${art(entry, context, { sizes: "100vw", hidden: true })}</span>${cover(entry, context, { sizes: "100vw", hidden: true })}</span><span class="paper"${lang(work.lang)}>${title(entry)}</span></a><p class="line"><span>${esc(work.subtitle)}</span></p></li>`;
  };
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
      fonts: ["700", "jpBlack", "400"],
      html: `<main id="main" class="home" data-home><header class="first"><h1 tabindex="-1">Perfect Collection</h1><p>If we're here to experience beauty, what beauty is worth our finite time?</p></header>
${sections.map((s) => `<section><h2 class="kind">${esc(s.name)}</h2><ul>${s.entries.map(opening).join("\n")}</ul></section>`).join("\n")}
<section class="finger"><p>${esc(why.meta.description)}</p><a class="link" href="${base}why">Why these works</a></section>
<section class="music"><h2 class="kind">Music</h2><ol>${songs}</ol></section>
<section class="end"><p>The beauty you were born to experience?</p><h2>You've found it.</h2><footer>${esc(why.meta.footer)}</footer></section></main>`,
    },
    ...entries.map(
      (entry, i): ArtPage => ({
        path: `works/${entry.work.slug}`,
        title: `${entry.work.title} — Perfect Collection`,
        fonts: [entry.work.lang ? "jpBlack" : "700", "400", "700"],
        html: `<main id="main" class="work" data-work="${entry.work.slug}" style="--accent:${entry.work.accent}"><div data-body>${backLink(base)}</div><div data-slide class="sheet"><div class="cover-side" data-sticky><div data-body class="spine-side">${spine(entry)}</div><div class="stand">${cover(entry, context, { sizes: "(width >= 56rem) 40vw, 76vw", eager: true })}</div></div><article data-body><p class="subtitle enter">${esc(entry.work.subtitle)}</p><div class="review enter" style="--i:2">${review(entry)}</div>${stepLinks(i, base)}</article></div></main>`,
      }),
    ),
    whyPage(base, ["700", "400"]),
  ];
}
