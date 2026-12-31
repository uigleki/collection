/** The covers as the pages show them. */
import sharp from "sharp";
import { thumbHashToRGBA } from "thumbhash";
import { coverFile } from "../content/collection.ts";
import { covers } from "../content/covers.ts";
import type { CoverMeta, Work } from "../content/types.ts";
import { esc, lang } from "./html.ts";

const bySlug = new Map<string, CoverMeta>(covers.map((c) => [c.slug, c]));
export const coverOf = (slug: string) => bySlug.get(slug);

/** Each cover's blurred stand-in. As WebP it is a few hundred bytes; the PNG that thumbhash itself writes takes thousands. */
const placeholders = new Map(
  await Promise.all(
    covers.map(async ({ slug, thumbhash }) => {
      const { w, h, rgba } = thumbHashToRGBA(Buffer.from(thumbhash, "base64"));
      const webp = await sharp(rgba, {
        raw: { width: w, height: h, channels: 4 },
      })
        .webp({ quality: 60 })
        .toBuffer();
      const url = `data:image/webp;base64,${webp.toString("base64")}`;
      return [slug as string, url] as const;
    }),
  ),
);

/** The same everywhere, so that the same file is shown everywhere, and nothing has to be decoded while a cover flies. */
const SIZES = "(width >= 48rem) 22vw, 56vw";

/** The art itself: its blurred stand-in with the file over it. A work without licensed art gets its title on its color. */
export function art(work: Work, asset: (file: string) => string, alt = "") {
  const meta = coverOf(work.slug);
  if (!meta)
    return `<span class="plate" aria-hidden="true"${lang(work.lang)}><span>${esc(work.title)}</span></span>`;
  const url = (w: number) => asset(`works/${coverFile(work.slug, w)}`);
  return `<img src="${placeholders.get(work.slug)}" alt=""/><img data-art fetchpriority="high" decoding="async" srcset="${meta.widths.map((w) => `${url(w)} ${w}w`).join(", ")}" sizes="${SIZES}" src="${url(meta.width)}" alt="${esc(alt)}" width="${meta.width}" height="${meta.height}"/>`;
}

/** A cover that travels between pages. Its parent is the place it returns to. */
export const cover = (work: Work, asset: (file: string) => string, alt = "") =>
  `<span class="box" style="--accent:${work.accent}"><span class="cover" data-cover="${work.slug}">${art(work, asset, alt)}</span></span>`;
