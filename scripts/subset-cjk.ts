/**
 * Builds the CJK fonts the site is made from, so Chinese and Japanese text has the same letterforms on every device instead of those of whatever font it has.
 *
 * One code point can have different correct shapes in Chinese and in Japanese (直, 骨, 今), so there is a font for each:
 *   - Noto Sans CJK SC, for Chinese and wherever no language is stated
 *   - Noto Sans CJK JP, for :lang(ja); its light weight draws the works' titles
 *
 * Only the characters in the Markdown files are kept. The build cuts the fonts down once more, to what each of them draws (src/site/fonts.ts).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import subsetFont from "subset-font";
import { siteCharacters } from "./cjk-characters.ts";
import { download } from "./download.ts";

const ROOT = resolve(import.meta.dirname, "..");
const OUT_DIR = resolve(ROOT, "src/assets/fonts");

const BASE = "https://cdn.jsdelivr.net/gh/notofonts/noto-cjk@main/Sans/OTF";

const FACES = [
  {
    label: "SC",
    source: `${BASE}/SimplifiedChinese/NotoSansCJKsc-Regular.otf`,
    out: "noto-sans-cjk-sc-subset.woff2",
  },
  {
    label: "JP",
    source: `${BASE}/Japanese/NotoSansCJKjp-Regular.otf`,
    out: "noto-sans-cjk-jp-subset.woff2",
  },
  {
    label: "JP Light",
    source: `${BASE}/Japanese/NotoSansCJKjp-Light.otf`,
    out: "noto-sans-cjk-jp-light-subset.woff2",
  },
] as const;

// text-spacing-trim needs halt; kern is on by default.
// Each kept feature adds its alternate glyphs to the files, so only these are kept; a feature the style sheets start using has to be added here and in src/site/fonts.ts.
const FEATURES = ["halt", "kern", "palt"];

async function collectGlyphs(): Promise<string> {
  const set = await siteCharacters();
  // Always keep the full kana blocks so any Japanese title stays consistent even if a specific kana isn't currently on the site.
  for (let c = 0x3040; c <= 0x30ff; c++) set.add(String.fromCodePoint(c));
  return [...set].sort().join("");
}

async function build(glyphs: string, face: (typeof FACES)[number]) {
  console.log(`[${face.label}] downloading source face…`);
  const src = await download(face.source);
  console.log(`[${face.label}]   source ${(src.length / 1e6).toFixed(1)} MB`);

  const woff2 = await subsetFont(src, glyphs, {
    targetFormat: "woff2",
    keepFeatures: FEATURES,
  });
  const out = resolve(OUT_DIR, face.out);
  await writeFile(out, woff2);
  console.log(
    `[${face.label}] ✓ wrote ${out.replace(`${ROOT}/`, "")}  ${(woff2.length / 1024).toFixed(1)} KB`,
  );
}

async function main() {
  const glyphs = await collectGlyphs();
  console.log(`Collecting glyphs → ${[...glyphs].length} unique codepoints`);
  await mkdir(OUT_DIR, { recursive: true });
  // Each face is a ~16 MB download, and they share only the glyph set above, so they are built in parallel.
  await Promise.all(FACES.map((face) => build(glyphs, face)));
}

await main();
