import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { fontCharacters, siteCharacters } from "./cjk-characters.ts";

const FONTS = resolve(import.meta.dirname, "../src/assets/fonts");

describe("CJK font files", () => {
  it.each([
    "noto-sans-cjk-sc-subset.woff2",
    "noto-sans-cjk-jp-subset.woff2",
    "noto-sans-cjk-jp-light-subset.woff2",
  ])("%s has a glyph for every CJK character on the site", async (file) => {
    const drawn = fontCharacters(readFileSync(resolve(FONTS, file)));
    const missing = [...(await siteCharacters())].filter(
      (character) => !drawn.has(character),
    );
    expect(missing, "run `pnpm run fonts:cjk` to add them").toEqual([]);
  });
});
