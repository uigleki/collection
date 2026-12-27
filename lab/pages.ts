/**
 * The prototype's pages as HTML strings: the same markup and classes as the site's components, so the two look alike and only the way they work differs.
 * Runs at build time only.
 */
import sharp from "sharp";
import { thumbHashToRGBA } from "thumbhash";
import { load } from "../src/content/load.ts";
import { covers } from "../src/data/generated/covers.ts";
import { contentLicense, siteTitle } from "../src/data/site.ts";
import type { Work } from "../src/data/types.ts";

export const { collection, why, tagline } = load();

export const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const lang = (l?: string) => (l ? ` lang="${l}"` : "");
export const two = (n: number) => String(n).padStart(2, "0");

/** Each cover's blurred placeholder. As WebP it is a few hundred bytes; the PNG thumbhash itself writes is not compressed and takes thousands. */
export const placeholders = new Map<string, string>(
  await Promise.all(
    covers.map(async ({ slug, thumbhash }) => {
      const { w, h, rgba } = thumbHashToRGBA(
        Uint8Array.from(atob(thumbhash), (c) => c.charCodeAt(0)),
      );
      const webp = await sharp(rgba, {
        raw: { width: w, height: h, channels: 4 },
      })
        .webp({ quality: 60 })
        .toBuffer();
      return [
        slug,
        `data:image/webp;base64,${webp.toString("base64")}`,
      ] as const;
    }),
  ),
);

export interface Entry {
  work: Work;
  label: string;
  night: number;
}
let night = 2;
export const sections = collection.categories.map(({ name, works }) => ({
  name,
  entries: works.map(
    (work, i): Entry => ({
      work,
      label: `${name} ${two(i + 1)}`,
      night: night++,
    }),
  ),
}));
export const entries = sections.flatMap((s) => s.entries);
export const fullNight = entries.length + 1;

export const icon = (body: string, filled = false) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" ${filled ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"'}>${body}</svg>`;
const chevron = (step: number) =>
  icon(`<path d="${step === 1 ? "M9 6l6 6-6 6" : "M15 18l-6-6 6-6"}"/>`);

const line = (text: string, at?: number) =>
  `<span class="line-mask block"><span class="rise block"${at === undefined ? "" : ` style="--at:${at}ms"`}>${esc(text)}</span></span>`;

/** A control and its hint. With `href` it is a link, so it works before any script has run. */
function control(o: {
  id: string;
  hint: string;
  place: string;
  icon: string;
  className: string;
  href?: string;
  attrs?: string;
}) {
  const tag = o.href ? "a" : "button";
  // Only a button can invoke a hint natively; the script opens a link's.
  return `<${tag} ${o.href ? `href="${o.href}"` : 'type="button"'} aria-labelledby="${o.id}" interestfor="${o.id}" class="icon-button ${o.className}" ${o.attrs ?? ""}>${o.icon}</${tag}><span id="${o.id}" popover="hint" class="hint hint-${o.place}">${o.hint}</span>`;
}

function cover(
  work: Work,
  o: {
    asset: (file: string) => string;
    sizes: string;
    className?: string;
    priority?: boolean;
  },
) {
  const { slug, title } = work;
  const meta = covers.find((c) => c.slug === slug);
  const shell = (ratio: string, inner: string, cls = "") =>
    `<div style="aspect-ratio:${ratio};--work-accent:${work.accent}" class="relative ${o.className ?? ""}"><div data-cover="${slug}" class="absolute inset-0 overflow-hidden rounded-sm ${cls}">${inner}</div></div>`;
  if (!meta)
    return shell(
      "3 / 4",
      `<span${lang(work.lang)} aria-hidden="true" class="select-none text-6xl font-light text-muted/50">${esc([...title][0] ?? "")}</span>`,
      "flex items-center justify-center border border-border/70 bg-surface",
    );
  const url = (w: number) => o.asset(`${slug}-${w}.avif`);
  return shell(
    `${meta.width} / ${meta.height}`,
    `<img src="${placeholders.get(slug)}" alt="" aria-hidden="true" class="absolute inset-0 h-full w-full object-cover"/>` +
      `<img data-art loading="${o.priority ? "eager" : "lazy"}" fetchpriority="${o.priority ? "high" : "auto"}" decoding="async" srcset="${meta.widths.map((w) => `${url(w)} ${w}w`).join(", ")}" sizes="${o.sizes}" src="${url(meta.widths.at(-1) ?? 0)}" alt="Cover art of ${esc(title)}" width="${meta.width}" height="${meta.height}" class="relative h-full w-full object-cover transition-opacity duration-500"/>` +
      `<span aria-hidden="true" class="cover-frame pointer-events-none absolute inset-0 rounded-sm"></span>`,
  );
}

export interface Page {
  /** Below the prototype's root: "" or "works/<slug>". */
  path: string;
  title: string;
  html: string;
  /** Font files its first screen uses, most important first. */
  fonts: string[];
}

const heading = (name: string, count: number, cls: string) =>
  `<header class="reveal-fade flex items-end ${cls}"><div class="flex items-baseline gap-4"><h2 class="text-title font-light tracking-tight">${esc(name)}</h2><span class="font-mono text-caption text-muted tabular-nums">${two(count)}</span></div></header>`;

function home(base: string, asset: (file: string) => string): Page {
  const row = ({ work, label, night }: Entry) =>
    `<article data-night="${night}" style="--from:28px" class="reveal py-16 first:pt-0 md:py-20"><a href="${base}works/${work.slug}" aria-label="${esc(work.title)} — open" style="--work-accent:${work.accent}" class="group grid gap-7 md:grid-cols-[11rem_1fr] md:gap-10 lg:grid-cols-[13rem_1fr]"><div class="cover-glow w-40 md:w-auto">${cover(work, { asset, sizes: "(width >= 64rem) 13rem, (width >= 48rem) 11rem, 10rem" })}</div><div class="max-w-xl self-center"><h3${lang(work.lang)} class="mask line-mask text-title font-normal tracking-tight"><span class="line block"><span class="underline-grow">${esc(work.title)}</span></span></h3><p class="mt-3 text-lead text-muted italic transition-colors duration-500 group-hover:text-foreground">${esc(work.subtitle)}</p><p class="mt-5 font-mono text-caption text-muted tabular-nums">${label}</p></div></a></article>`;
  const track = (t: (typeof collection.music)[number]) =>
    `<li style="--from:14px" class="reveal grid gap-1 py-5 md:grid-cols-[1fr_1.15fr] md:items-baseline md:gap-8"><span class="text-body"><span${lang(t.artistLang)} class="font-mono text-caption text-muted">${esc(t.artist)}<span aria-hidden="true" class="mx-2">·</span></span><span${lang(t.lang)} class="font-medium">${esc(t.title)}</span></span><span class="text-caption text-muted italic md:text-body">${esc(t.subtitle)}</span></li>`;
  const html = `<main id="main" class="relative">
<section data-night="1" class="relative flex min-h-svh flex-col justify-end px-5 pb-20 md:px-12 md:pb-24"><div class="max-w-3xl"><h1 tabindex="-1" class="text-display font-light tracking-tight">${line("Perfect", 50)}${line("Collection", 140)}</h1><p class="mt-6 max-w-xl text-lead text-muted">${line("If we're here to experience beauty,", 280)}${line("what beauty is worth our finite time?", 380)}</p></div></section>
<div class="scrim"><div class="mx-auto max-w-6xl px-5 md:px-12"><div class="md:max-w-[58%]">
${sections.map((s) => `<section>${heading(s.name, s.entries.length, "min-h-[34vh] py-16 md:min-h-[42vh]")}${s.entries.map(row).join("\n")}</section>`).join("\n")}
</div>
<section class="relative flex min-h-[90vh] flex-col items-center justify-center py-24 text-center"><p class="reveal-fade max-w-md text-lead leading-relaxed italic">${esc(why.meta.description)}</p><div class="reveal-fade mt-12"><a href="/why" class="pill text-body text-foreground hover:text-accent">Why these works</a></div></section>
<section data-music class="relative py-20 md:py-28">${heading("Music", collection.music.length, "mb-14 min-h-[24vh]")}<ul class="divide-y divide-border/60">${collection.music.map(track).join("\n")}</ul></section>
<footer class="relative flex min-h-svh flex-col justify-center"><div class="reveal-fade"><p class="max-w-xl text-lead text-muted italic">The beauty you were born to experience?</p><h2 class="mt-10 text-display-large font-light tracking-tight"><span class="mask line-mask block"><span class="line block">You've found it.</span></span></h2></div><div class="absolute right-0 bottom-0 left-0 flex flex-wrap items-baseline justify-between gap-6 border-t border-border/60 pt-6 pb-10 text-caption text-muted"><p><a href="/credits" class="link-draw">Colophon</a></p><p><a href="${contentLicense.url}" rel="license noopener" class="link-draw">${contentLicense.name}</a></p><p class="italic">${esc(why.meta.footer)}</p></div></footer>
</div></div></main>`;
  return { path: "", title: siteTitle, html, fonts: ["300", "400"] };
}

function workPage(
  { work, label, night }: Entry,
  i: number,
  base: string,
  asset: (file: string) => string,
): Page {
  const at = (ms: number) => `style="--at:${ms}ms"`;
  const sides = [
    [-1, entries[i - 1]],
    [1, entries[i + 1]],
  ] as const;
  const n = work.review.length;
  const edge = sides
    .map(([step, to]) =>
      to
        ? `<div class="hidden lg:contents">${control({ id: `edge${step}`, hint: `<span class="sr-only">${step === 1 ? "Next" : "Previous"}: </span><span${lang(to.work.lang)}>${esc(to.work.title)}</span>`, place: step === 1 ? "middle-right" : "middle-left", icon: chevron(step), href: `${base}works/${to.work.slug}`, attrs: `data-step="${step}"`, className: `fixed top-1/2 z-50 -translate-y-1/2 ${step === 1 ? "right-(--control-inset)" : "left-(--control-inset)"}` })}</div>`
        : "",
    )
    .join("");
  const shelf = sides
    .map(([step, to]) =>
      to
        ? `<a href="${base}works/${to.work.slug}" data-step="${step}" class="flex flex-col gap-1 ${step === 1 ? "col-start-2 items-end text-right" : "items-start"}"><span class="flex items-center gap-1.5 font-mono text-caption text-muted ${step === 1 ? "flex-row-reverse" : ""}">${chevron(step)}${step === 1 ? "Next" : "Previous"}</span><span${lang(to.work.lang)} class="text-body text-balance"><span class="link-draw">${esc(to.work.title)}</span></span></a>`
        : "",
    )
    .join("");
  const html = `<main id="main" data-night="${night}" data-dim="1" style="--work-accent:${work.accent}" class="relative mx-auto max-w-6xl touch-pan-y touch-pinch-zoom px-5 md:px-12 lg:px-[clamp(3rem,41rem-50vw,5rem)]">
${control({ id: "back", hint: "Back to the collection", place: "top-left", icon: icon('<path d="M19 12H5M11 18l-6-6 6-6"/>'), href: base, attrs: "data-back", className: "fixed top-(--control-inset) left-(--control-inset) z-50" })}${edge}
<div data-slide class="grid gap-10 pt-20 pb-24 md:grid-cols-[minmax(0,26rem)_1fr] md:gap-16"><div data-sticky class="md:sticky md:top-20 md:self-start">${cover(work, { asset, priority: true, sizes: "(width >= 48rem) 24rem, min(24rem, 100vw - 2.5rem)", className: "mx-auto max-w-sm md:mx-0" })}</div>
<article class="max-w-2xl pb-10"><p class="enter mb-6 font-mono text-caption text-muted tabular-nums" ${at(40)}>${label}</p><h1 tabindex="-1"${lang(work.lang)} class="text-display font-normal tracking-tight">${line(work.title)}</h1><p class="enter mt-5 text-lead text-muted italic" ${at(80)}>${esc(work.subtitle)}</p><div aria-hidden="true" class="accent-rule enter my-10 h-px" ${at(120)}></div>
<dl class="space-y-9">${work.review.map((p, k) => `<div class="enter" ${at(160 + k * 50)}><dt class="accent-label text-body font-medium">${esc(p.label)}</dt><dd class="mt-2 text-body text-muted">${esc(p.text)}</dd></div>`).join("")}</dl>
${work.shortcomings ? `<aside class="enter mt-14 border-l border-border pl-6" ${at(200 + n * 50)}><h2 class="text-body font-medium text-muted">${esc(work.shortcomings.heading)}</h2><dl class="mt-5 space-y-6">${work.shortcomings.points.map((p) => `<div><dt class="text-body font-medium text-muted">${esc(p.label)}</dt><dd class="mt-1.5 text-body text-muted">${esc(p.text)}</dd></div>`).join("")}</dl></aside>` : ""}
<nav aria-label="Shelf" class="enter mt-16 grid grid-cols-2 gap-x-6 lg:hidden" ${at(250 + n * 50)}>${shelf}</nav></article></div></main>`;
  return {
    path: `works/${work.slug}`,
    title: `${work.title} — ${siteTitle}`,
    html,
    fonts: [
      ...(work.lang === "ja" ? ["jp"] : []),
      "400",
      "mono",
      "400i",
      "500",
    ],
  };
}

export const pagesFor = (
  base: string,
  asset: (file: string) => string,
): Page[] => [
  home(base, asset),
  ...entries.map((e, i) => workPage(e, i, base, asset)),
];

const themeToggle = control({
  id: "theme",
  hint: "Switch theme",
  place: "top-right",
  attrs: "data-theme-toggle",
  className: "fixed top-(--control-inset) right-(--control-inset) z-50",
  icon: `<span class="glyph" data-target-theme="light">${icon('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8"/>')}</span><span class="glyph" data-target-theme="dark">${icon('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>', true)}</span>`,
});
const backToTop = control({
  id: "top",
  hint: "Back to top",
  place: "bottom-right",
  attrs: "data-top inert",
  className:
    "fixed right-(--control-inset) bottom-(--control-inset) z-50 opacity-0",
  icon: icon('<path d="M12 19V5M6 11l6-6 6 6"/>'),
});

/** The whole document around a page. */
export function documentFor(
  page: Page,
  o: {
    background: { dark: string; light: string };
    springs: string;
    style: string;
    head: string;
    inline: string;
  },
): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><!--csp--><meta name="viewport" content="width=device-width, initial-scale=1.0"/><title>${esc(page.title)}</title><meta name="description" content="${esc(tagline)}"/><meta name="robots" content="noindex"/><meta name="referrer" content="same-origin"/><meta name="color-scheme" content="light dark"/><meta name="theme-color" media="(prefers-color-scheme: light)" content="${o.background.light}" data-theme="light"/><meta name="theme-color" media="(prefers-color-scheme: dark)" content="${o.background.dark}" data-theme="dark"/>${o.head}<style>${o.style}</style><script>${o.inline}</script><link rel="icon" type="image/svg+xml" href="/favicon.svg"/></head><body style="${esc(o.springs)}"><a href="#main" class="skip-link">Skip to content</a><div aria-hidden="true" class="poster fixed inset-0 -z-20"></div><div id="sky" aria-hidden="true" class="pointer-events-none fixed inset-x-0 top-0 -z-10 h-lvh opacity-0"></div>${themeToggle}${backToTop}<div data-layer>${page.html}</div></body></html>`;
}
