/** What stands on every page. */
import type { ReviewPoint, RichText, Track } from "../content/types.ts";
import { contentLicense, siteTitle, workPath } from "./address.ts";
import { art, cover, coverOf } from "./covers.ts";
import { each, esc, lang, phrases, rich } from "./html.ts";
import { colorsOf, type Entry, songId, tracks, why, works } from "./shelf.ts";

export interface Page {
  path: string;
  title: string;
  html: string;
  /** False for the page that stands in for one that does not exist. */
  real: boolean;
}
type Asset = (file: string) => string;

/** Rows of songs in the overview. */
const ROWS = 6;

const icon = (body: string) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const named = (name: string) => `aria-label="${name}" title="${name}"`;
/** The script goes back to where the reader was. Without it the way leads to the work's place in the list. */
const backLink = (slug = "") =>
  `<a class="round back" data-back href="/${slug && `#${slug}`}" ${named("Back to the collection")}>${icon('<path d="M14.5 5.5 8 12l6.5 6.5"/>')}</a>`;
const upButton = `<button type="button" class="round up" ${named("Back to the start")}>${icon('<path d="M5.5 14.5 12 8l6.5 6.5"/>')}</button>`;
const controls = (moves = "the background") =>
  `<div class="controls"><button type="button" class="round" data-motion ${named(`Pause ${moves}`)}>${icon('<path class="pause" d="M9 6.5v11M15 6.5v11"/><path class="play" d="M9 6.5v11l8.5-5.5z"/>')}</button><button type="button" class="round" data-theme-toggle ${named("Switch between light and dark")}>${icon('<circle cx="12" cy="12" r="7.2"/><path d="M12 4.8a7.2 7.2 0 0 1 0 14.4z" fill="currentColor"/>')}</button></div>`;

/** Said the same way in the overview and in the list: it is the same line that goes from one to the other. In the list the title has its song's own color. */
function label(t: Track, colored = false) {
  const own = colored && colorsOf(t);
  const color = own
    ? ` style="--own:light-dark(${own.light},${own.dark})"`
    : "";
  return `<span class="artist"${lang(t.artistLang)}>${esc(t.artist)}</span><span class="dash"> - </span><span class="title"${color}${lang(t.lang)}>${esc(t.title)}</span>`;
}
const textOf = (text: RichText) => text.map((span) => span.text).join("");

function home(asset: Asset): string {
  const covers = each(
    works,
    ({ work }) =>
      `<li><a href="#${work.slug}" ${named(esc(work.title))}${lang(work.lang)}><span class="box" style="--accent:${work.accent}"><span class="cover">${art(work, asset)}</span></span></a></li>`,
  );
  const list = each(
    works,
    ({ work, kind }) =>
      `<li id="${work.slug}">${kind ? `<h2>${esc(kind)}</h2>` : ""}<a data-with href="${workPath(work.slug)}"><span class="mover" data-mover>${cover(work, asset)}</span><span class="place"><span class="words" data-words><strong${lang(work.lang)}>${phrases(work)}</strong><span class="line">${esc(work.subtitle)}</span></span></span></a></li>`,
  );
  const songs = tracks.map((track, n) => ({ track, id: songId(n) }));
  const rows = Array.from({ length: ROWS }, (_, r) => {
    // One after the other along a row, so that the rows begin with different artists.
    const own = songs.filter(
      (_, n) => Math.floor((n * ROWS) / tracks.length) === r,
    );
    return `<ul>${each(own, ({ track, id }) => `<li><a href="#${id}">${label(track)}</a></li>`)}</ul>`;
  }).join("");
  const music = each(
    songs,
    ({ track, id }) =>
      `<li id="${id}" tabindex="-1"><p class="song">${label(track, true)}</p><em>${esc(track.subtitle)}</em></li>`,
  );
  return `<main id="main" class="home" data-home><div data-camera><div class="overview">${controls("the background and the rows of songs")}<header class="first"><h1 tabindex="-1">${siteTitle}</h1><p>${esc(textOf(why.data.opening[0] ?? []))}</p></header><nav aria-label="Everything here"><ul class="covers">${covers}</ul><div class="titles">${rows}</div></nav></div><div class="list"><ol class="works">${list}</ol><section class="music" aria-label="Music"><h2>Music</h2><ol class="songs">${music}</ol></section><section class="end"><p>${esc(why.meta.description)}</p><nav aria-label="About"><a class="link" href="/why">${esc(why.meta.title)}</a><a class="link" href="/credits">Colophon</a></nav></section></div></div>${upButton}</main>`;
}

const points = (list: readonly ReviewPoint[]) =>
  `<dl>${each(list, (p) => `<div><dt>${esc(p.label)}</dt><dd>${esc(p.text)}</dd></div>`)}</dl>`;

function step(to: Entry | undefined, side: -1 | 1) {
  if (!to) return "";
  const { work } = to;
  return `<a data-step="${side}" class="${side === 1 ? "next" : "previous"}" href="${workPath(work.slug)}"><small>${side === 1 ? "Next" : "Previous"}</small><span${lang(work.lang)}>${phrases(work)}</span></a>`;
}

function workPage({ work }: Entry, n: number, asset: Asset): string {
  const less = work.shortcomings;
  return `<main id="main" class="work" data-work="${work.slug}"><div data-body>${backLink(work.slug)}${controls()}</div><div data-slide class="sheet" data-with><div class="stand" data-sticky><i class="shade" data-body></i>${cover(work, asset, `Cover art of ${work.title}`)}</div><div class="place"><div class="words" data-words><h1 tabindex="-1"${lang(work.lang)}>${phrases(work)}</h1><p class="line">${esc(work.subtitle)}</p></div></div><article data-body><div class="review enter">${points(work.review)}${less ? `<aside><h2>${esc(less.heading)}</h2>${points(less.points)}</aside>` : ""}</div><nav class="steps enter" style="--i:1" aria-label="Other works">${step(works[n - 1], -1)}${step(works[n + 1], 1)}</nav></article></div></main>`;
}

/** The essay, word for word. */
function essay(asset: Asset): string {
  const { meta, data } = why;
  /** What is said in a line or two stands large, and is only broken between two sentences where it can be. */
  const isSaid = (text: RichText) => textOf(text).length < 80;
  const said = (text: RichText) =>
    `<p class="said">${textOf(text)
      .split(/(?<=[.?!]) /)
      .map((one) => `<span>${esc(one)}</span>`)
      .join(" ")}</p>`;
  const p = (text: RichText) => `<p>${rich(text)}</p>`;
  const line = (text: RichText) => (isSaid(text) ? said(text) : p(text));
  const [first = [], ...opening] = data.opening;
  const last = data.closing.at(-1) ?? [];
  const these = each(
    works,
    ({ work }) =>
      `<li><a href="${workPath(work.slug)}" ${named(esc(work.title))}${lang(work.lang)}><span class="box" style="--accent:${work.accent}"><span class="cover">${art(work, asset)}</span></span></a></li>`,
  );
  return `<main id="main" class="text essay">${backLink()}${controls()}<article><header data-light="all"><h1 tabindex="-1">${esc(meta.title)}</h1><p class="epigraph">${esc(meta.description)}</p></header><section class="opening" data-light="all">${line(first)}${each(opening, line)}<ul class="these">${these}</ul></section>${each(
    data.sections,
    (s) =>
      `<section class="part" data-light="why-${data.sections.indexOf(s) + 1}"><h2>${esc(s.title)}</h2><div class="body"><p class="intro">${rich(s.intro)}</p>${each(
        s.concepts,
        (c) => {
          const pair = c.explanation.flatMap((e) =>
            "label" in e
              ? `<p><b>${esc(e.label)}:</b> <span>${rich(e.text)}</span></p>`
              : [],
          );
          return `<h3>${esc(c.title)}</h3>${each(c.explanation, (e) =>
            "label" in e ? "" : p(e),
          )}${pair.length ? `<div class="pair">${pair.join("")}</div>` : ""}`;
        },
      )}<div class="outro">${line(s.outro)}</div></div></section>`,
  )}<section class="closing" data-light="why-3">${each(data.closing.slice(0, -1), line)}</section><section class="found" data-light="end">${line(last)}<footer>${esc(meta.footer)}</footer></section></article></main>`;
}

function credits(): string {
  const covered = works.flatMap(({ work }) => {
    const meta = coverOf(work.slug);
    return meta ? [{ work, meta }] : [];
  });
  return `<main id="main" class="text colophon">${backLink()}${controls()}<article><header><h1 tabindex="-1">Colophon</h1></header>
<section><h2>Cover art</h2><p>Shown in true color, unfiltered, at reduced size, linking to each source — the art belongs to its creators.</p><ul class="sources">${each(covered, ({ work, meta }) => `<li><span${lang(work.lang)}>${phrases(work)}</span><a class="link" href="${meta.sourceUrl}" rel="noopener">${esc(meta.credit)}</a></li>`)}</ul></section>
<section><h2>Letterforms</h2><p>Latin — Ubuntu, by Dalton Maag (Ubuntu Font Licence), self-hosted.</p><p>CJK — Noto Sans CJK (SIL OFL), subset to this site's glyphs in both Simplified-Chinese and Japanese forms, so every title keeps its own regional letterforms.</p></section>
<section><h2>Machinery</h2><p>Plain HTML, CSS and TypeScript, built with Vite — the ground is WebGL, the scrolling is the browser's own. No trackers, no analytics, no cookies.</p></section>
<section><h2>License</h2><p>Text and curation <a class="link" href="${contentLicense.url}" rel="license noopener">${contentLicense.name}</a>; code <a class="link" href="https://www.gnu.org/licenses/agpl-3.0.html" rel="license noopener">AGPL-3.0-only</a>, with <a class="link" href="https://github.com/uigleki/collection" rel="noopener">source on GitHub</a>. Cover art remains the property of its creators, shown reduced with credit — any rights holder's removal request will be honored immediately.</p></section></article></main>`;
}

const lost = `<main id="main" class="lost">${controls()}<h1 tabindex="-1">Nothing stands here.</h1><p>Whatever stood here has set below the horizon.</p><a class="link" href="/">Return to the collection</a></main>`;

const titled = (name: string) => `${name} — ${siteTitle}`;

export function everyPage(asset: Asset): Page[] {
  const real = (path: string, title: string, html: string): Page => ({
    path,
    title,
    html,
    real: true,
  });
  return [
    real("/", siteTitle, home(asset)),
    real("/why", titled(why.meta.title), essay(asset)),
    ...works.map((entry, n) =>
      real(
        workPath(entry.work.slug),
        titled(entry.work.title),
        workPage(entry, n, asset),
      ),
    ),
    real("/credits", titled("Colophon"), credits()),
    { path: "/404", title: titled("Not found"), html: lost, real: false },
  ];
}
