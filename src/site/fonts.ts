/** The fonts, each cut down to the characters the pages have, so that text can be painted at once and never in another font first. */
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import subsetFont from "subset-font";
import { CJK_FEATURES, CJK_RANGE, isCjk } from "../content/cjk.ts";
import { unesc } from "./html.ts";

const FONTS = join(import.meta.dirname, "../assets/fonts");
const require = createRequire(import.meta.url);

const latin = (weight: number) => ({
  name: `ubuntu-${weight}`,
  file: require.resolve(
    `@fontsource/ubuntu/files/ubuntu-latin-${weight}-normal.woff2`,
  ),
  family: "Ubuntu",
  weight,
  text: "latin" as const,
  first: weight < 500,
});
/** The order in which the first screen needs them. */
const FACES = [
  latin(400),
  latin(300),
  latin(500),
  {
    name: "cjk-jp-400",
    file: join(FONTS, "noto-sans-cjk-jp-subset.woff2"),
    family: "CJK-JP",
    weight: 400,
    text: "ja" as const,
    first: true,
  },
  {
    name: "cjk-sc-400",
    file: join(FONTS, "noto-sans-cjk-sc-subset.woff2"),
    family: "CJK",
    weight: 400,
    text: "zh" as const,
    first: true,
  },
  {
    name: "cjk-jp-300",
    file: join(FONTS, "noto-sans-cjk-jp-light-subset.woff2"),
    family: "CJK-JP",
    weight: 300,
    text: "titles" as const,
    first: false,
  },
];
/** A tag, with whatever its attributes hold, or the text up to the next one. */
const TOKENS = /<(\/?)(\w+)((?:"[^"]*"|[^">])*)>|([^<]+)/g;

/** The characters of some HTML, by the font that draws them. */
function charactersOf(html: string) {
  const found = { latin: "", ja: "", titles: "", zh: "" };
  const open: { name: string; ja: boolean; title: boolean }[] = [];
  for (const [tag, end, name = "", attributes = "", text] of html.matchAll(
    TOKENS,
  )) {
    const inside = open.at(-1);
    if (text !== undefined) {
      for (const c of unesc(text))
        if (!isCjk(c)) found.latin += c;
        else if (inside?.ja) {
          found.ja += c;
          if (inside.title) found.titles += c;
        } else found.zh += c;
    } else if (end) {
      if (open.pop()?.name !== name)
        throw new Error(`fonts: ${tag} closes nothing`);
    } else if (!attributes.endsWith("/")) {
      const lang = attributes.match(/ lang="([^"]*)"/)?.[1];
      open.push({
        name,
        ja: lang ? lang === "ja" : inside?.ja === true,
        title: /^(h1|strong)$/.test(name) || inside?.title === true,
      });
    }
  }
  return found;
}

export async function fonts(
  html: string,
  emit: (name: string, data: Buffer) => string,
): Promise<{ css: string; first: string[] }> {
  const text = charactersOf(html);
  const all = await Promise.all(
    FACES.map(async (face) => ({
      ...face,
      url: emit(
        `${face.name}.woff2`,
        await subsetFont(await readFile(face.file), text[face.text], {
          targetFormat: "woff2",
          keepFeatures: [...CJK_FEATURES, "liga"],
          // Instructions for coarse screens: two thirds of each file, and phones and Macs ignore them.
          noHinting: true,
        }),
      ),
    })),
  );
  return {
    css: all
      .map(
        ({ family, weight, text, url }) =>
          `@font-face{font-family:"${family}";font-weight:${weight};font-display:block;${text === "latin" ? "" : `${CJK_RANGE};`}src:url("${url}") format("woff2")}`,
      )
      .join(""),
    first: all.filter(({ first }) => first).map(({ url }) => url),
  };
}
