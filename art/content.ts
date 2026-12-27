/** The markup and texts the three art directions share. Runs at build time only. */
import {
  type Entry,
  entries,
  esc,
  lang,
  placeholders,
  why,
} from "../lab/pages.ts";
import { covers } from "../src/data/generated/covers.ts";
import type { RichText } from "../src/data/types.ts";

export interface ArtPage {
  /** Below the direction's root: "", "why" or "works/<slug>". */
  path: string;
  title: string;
  html: string;
  /** Font files its first screen uses, most important first. */
  fonts: string[];
}
export interface Context {
  base: string;
  asset: (file: string) => string;
}

export const metaOf = (slug: string) => covers.find((c) => c.slug === slug);
export const ratioOf = (slug: string) => {
  const meta = metaOf(slug);
  return meta ? meta.width / meta.height : 0.7;
};

/** The art itself: its blurred stand-in with the file over it. A work without licensed art gets its title on its color. */
export function art(
  { work }: Entry,
  { asset }: Context,
  o: { sizes: string; eager?: boolean; hidden?: boolean },
) {
  const meta = metaOf(work.slug);
  if (!meta)
    return `<span class="plate"${lang(work.lang)}${o.hidden ? ' aria-hidden="true"></span>' : `><span>${esc(work.title)}</span></span>`}`;
  const url = (w: number) => asset(`${work.slug}-${w}.avif`);
  return `<img src="${placeholders.get(work.slug)}" alt="" aria-hidden="true"/><img data-art loading="${o.eager ? "eager" : "lazy"}" fetchpriority="${o.eager ? "high" : "auto"}" decoding="async" srcset="${meta.widths.map((w) => `${url(w)} ${w}w`).join(", ")}" sizes="${o.sizes}" src="${url(meta.widths.at(-1) ?? 0)}" alt="${o.hidden ? "" : `Cover art of ${esc(work.title)}`}" width="${meta.width}" height="${meta.height}"/>`;
}
/** A cover that travels between pages. Its parent is the place it returns to. */
export const cover = (
  entry: Entry,
  context: Context,
  o: { sizes: string; eager?: boolean; hidden?: boolean },
) =>
  `<span class="box" style="--ratio:${ratioOf(entry.work.slug).toFixed(4)};--accent:${entry.work.accent}"><span class="cover" data-cover="${entry.work.slug}">${art(entry, context, o)}</span></span>`;

export const rich = (text: RichText) =>
  text
    .map((s) => (s.strong ? `<strong>${esc(s.text)}</strong>` : esc(s.text)))
    .join("");

export const review = ({ work }: Entry) => {
  const points = (list: typeof work.review) =>
    `<dl>${list.map((p) => `<div><dt>${esc(p.label)}</dt><dd>${esc(p.text)}</dd></div>`).join("")}</dl>`;
  return `${points(work.review)}${work.shortcomings ? `<aside><h2>${esc(work.shortcomings.heading)}</h2>${points(work.shortcomings.points)}</aside>` : ""}`;
};

export const neighbors = (i: number) =>
  ([-1, 1] as const).flatMap((step) => {
    const to = entries[i + step];
    return to ? [{ step, to }] : [];
  });
export const stepLinks = (i: number, base: string) =>
  `<nav class="steps" aria-label="Shelf">${neighbors(i)
    .map(
      ({ step, to }) =>
        `<a data-step="${step}" class="${step === 1 ? "next" : "previous"}" href="${base}works/${to.work.slug}"><small>${step === 1 ? "Next" : "Previous"}</small><span${lang(to.work.lang)}>${esc(to.work.title)}</span></a>`,
    )
    .join("")}</nav>`;

const arrow =
  '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>';
export const backLink = (base: string) =>
  `<a class="back" data-back href="${base}" aria-label="Back to the collection">${arrow}</a>`;

/** The essay, word for word. */
export function whyPage(base: string, fonts: string[]): ArtPage {
  const { meta, data } = why;
  const p = (t: RichText) => `<p>${rich(t)}</p>`;
  const html = `<main id="main" class="essay">${backLink(base)}<article><header><h1 tabindex="-1">${esc(meta.title)}</h1><p class="epigraph">${esc(meta.description)}</p></header><section class="opening">${data.opening.map(p).join("")}</section>${data.sections
    .map(
      (s) =>
        `<section><h2>${esc(s.title)}</h2>${p(s.intro)}${s.concepts
          .map(
            (c) =>
              `<section><h3>${esc(c.title)}</h3>${c.explanation
                .map((e) =>
                  "label" in e
                    ? `<p><b class="label">${esc(e.label)}:</b> ${rich(e.text)}</p>`
                    : p(e),
                )
                .join("")}</section>`,
          )
          .join("")}<div class="outro">${p(s.outro)}</div></section>`,
    )
    .join(
      "",
    )}<section class="closing">${data.closing.map(p).join("")}</section><footer>${esc(meta.footer)}</footer></article></main>`;
  return {
    path: "why",
    title: `${meta.title} — Perfect Collection`,
    html,
    fonts,
  };
}
