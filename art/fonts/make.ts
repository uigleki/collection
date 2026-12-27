/**
 * Makes the Japanese title faces the art directions use, from Noto Sans CJK JP (SIL Open Font License).
 * Run by hand with the folder of the downloaded OTF files: node art/fonts/make.ts <folder>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import subsetFont from "subset-font";
import { collection, entries } from "../../lab/pages.ts";

const folder = process.argv[2] ?? ".";
const titles = [...new Set(entries.map((e) => e.work.title).join(""))]
  .filter((c) => c > "\u2fff")
  .join("");
for (const weight of ["Light", "Black"]) {
  const data = await subsetFont(
    readFileSync(join(folder, `NotoSansCJKjp-${weight}.otf`)),
    titles,
    { targetFormat: "woff2", keepFeatures: ["halt", "kern", "palt", "vert"] },
  );
  writeFileSync(
    join(import.meta.dirname, `jp-${weight.toLowerCase()}.woff2`),
    data,
  );
}

/** The songs' names in bold, each language in its own letterforms. */
const names = (language: string) =>
  [
    ...new Set(
      collection.music
        .filter((t) => t.lang === language)
        .map((t) => t.title)
        .join(""),
    ),
  ]
    .filter((c) => c > "\u2fff")
    .join("");
for (const [region, language] of [
  ["jp", "ja"],
  ["sc", "zh-Hans"],
] as const)
  writeFileSync(
    join(import.meta.dirname, `${region}-bold.woff2`),
    await subsetFont(
      readFileSync(join(folder, `NotoSansCJK${region}-Bold.otf`)),
      names(language),
      { targetFormat: "woff2", keepFeatures: ["halt", "kern", "palt"] },
    ),
  );
