/**
 * Builds the three art directions into dist/client/1, /2 and /3, and the sketches into /a to /g, and what became of them into /h.
 * Run after lab/build.ts, whose files it adds to.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { Features, transform } from "lightningcss";
import subsetFont from "subset-font";
import { build, type Rolldown } from "vite";
import { entries, esc, placeholders, tagline } from "../lab/pages.ts";
import { pages as one } from "./1/page.ts";
import { pages as two } from "./2/page.ts";
import { pages as three } from "./3/page.ts";
import type { ArtPage } from "./content.ts";
import { pages as flowing } from "./h/page.ts";
import {
  book,
  contents,
  gallery,
  light,
  opening,
  pile,
} from "./sketch/page.ts";

const ROOT = resolve(import.meta.dirname, "..");
const OUT = join(ROOT, "dist/client");
const FILES = "/lab/a/";
const require = createRequire(import.meta.url);
const read = (path: string) => readFileSync(join(ROOT, path));

function emit(name: string, data: string | Buffer): string {
  const hash = createHash("sha256")
    .update(data)
    .digest("base64url")
    .slice(0, 8);
  const url = `${FILES}${name.replace(/(\.\w+)$/, `-${hash}$1`)}`;
  writeFileSync(join(OUT, url), data);
  return url;
}
const assets = new Map<string, string>();
const asset = (file: string) => {
  const url = assets.get(file) ?? emit(file, read(`src/assets/works/${file}`));
  assets.set(file, url);
  return url;
};

interface Face {
  file: string;
  family: string;
  css: string;
  text: "latin" | "ja" | "zh";
}
const latin = (style: string, css: string): Face => ({
  file: require.resolve(`@fontsource/ubuntu/files/ubuntu-latin-${style}.woff2`),
  family: "Ubuntu",
  css,
  text: "latin",
});
const jp = (file: string, weight: string): Face => ({
  file: join(ROOT, file),
  family: "CJK-JP",
  css: `font-weight:${weight}`,
  text: "ja",
});
const faces = {
  "300": latin("300-normal", "font-weight:300"),
  "400": latin("400-normal", "font-weight:400"),
  "400i": latin("400-italic", "font-weight:400;font-style:italic"),
  "500": latin("500-normal", "font-weight:500"),
  "700": latin("700-normal", "font-weight:700"),
  jp: jp("src/assets/fonts/noto-sans-cjk-jp-subset.woff2", "400"),
  jpLight: jp("art/fonts/jp-light.woff2", "300"),
  jpBlack: jp("art/fonts/jp-black.woff2", "900"),
  jpBold: jp("art/fonts/jp-bold.woff2", "700"),
  scBold: {
    file: join(ROOT, "art/fonts/sc-bold.woff2"),
    family: "CJK",
    css: "font-weight:700",
    text: "zh",
  },
  sc: {
    file: join(ROOT, "src/assets/fonts/noto-sans-cjk-sc-subset.woff2"),
    family: "CJK",
    css: "font-weight:400",
    text: "zh",
  },
} satisfies Record<string, Face>;
type FaceName = keyof typeof faces;

const directions: {
  id: string;
  pages: typeof one;
  faces: FaceName[];
  theme: { light: string; dark: string };
  toggle: boolean;
  extra?: () => string;
  /** Styles only: the browser does the rest. */
  sketch?: true;
}[] = [
  {
    id: "1",
    pages: one,
    faces: ["300", "400", "400i", "500", "jpLight", "jp", "sc"],
    theme: { light: "#050506", dark: "#050506" },
    toggle: false,
    extra: () =>
      `<div id="glow" aria-hidden="true">${entries
        .map(({ work }) => {
          const image = glows.get(work.slug);
          return `<i data-glow="${work.slug}" style="background-image:${image ? `url(${image})` : `radial-gradient(circle at 50% 35%, color-mix(in oklab, ${work.accent} 55%, #000), color-mix(in oklab, ${work.accent} 18%, #000))`}"></i>`;
        })
        .join("")}</div>`,
  },
  {
    id: "2",
    pages: two,
    faces: ["400", "500", "jp", "sc"],
    theme: { light: "#f4f5f6", dark: "#131416" },
    toggle: true,
  },
  {
    id: "3",
    pages: three,
    faces: ["400", "700", "jpBlack", "jpBold", "scBold", "jp", "sc"],
    theme: { light: "#ffffff", dark: "#000000" },
    toggle: true,
  },
  {
    id: "a",
    pages: light,
    faces: ["300", "400", "500", "jpLight", "jp", "sc"],
    theme: { light: "#ffffff", dark: "#060608" },
    toggle: false,
    sketch: true,
  },
  {
    id: "b",
    pages: book,
    faces: ["400", "500", "jp", "sc"],
    theme: { light: "#ffffff", dark: "#0b0b0d" },
    toggle: false,
    sketch: true,
  },
  {
    id: "c",
    pages: pile,
    faces: ["400", "500", "700", "jpBold", "jp", "sc"],
    theme: { light: "#ffffff", dark: "#0b0b0d" },
    toggle: false,
    sketch: true,
  },
  {
    id: "d",
    pages: gallery,
    faces: ["400", "500", "jp", "sc"],
    theme: { light: "#dfe0e2", dark: "#141517" },
    toggle: false,
    sketch: true,
  },
  {
    id: "e",
    pages: contents,
    faces: ["400", "500", "jp", "sc"],
    theme: { light: "#ffffff", dark: "#0b0b0d" },
    toggle: false,
    sketch: true,
  },
  {
    id: "g",
    pages: opening,
    faces: ["400", "500", "jp", "sc"],
    theme: { light: "#ffffff", dark: "#0b0b0d" },
    toggle: false,
    sketch: true,
  },
  {
    id: "h",
    pages: flowing,
    faces: ["300", "400", "500", "jpLight", "jp", "sc"],
    theme: { light: "#ffffff", dark: "#070709" },
    toggle: false,
    extra: () =>
      `<div id="glow" aria-hidden="true">${entries.map(({ work }) => `<i data-glow="${work.slug}"></i>`).join("")}</div>`,
  },
];

/** The light each cover throws: the cover so blurred that only its colors are left, dimmed so that white text stays readable on it. */
const sharp = (await import("sharp")).default;
const glows = new Map<string, string>();
for (const { work } of entries) {
  if (!placeholders.has(work.slug)) continue;
  const small = readdirSync(join(ROOT, "src/assets/works"))
    .filter((f) => f.startsWith(`${work.slug}-`))
    .sort()[0];
  const image = await sharp(read(`src/assets/works/${small}`))
    .resize(48, 72, { fit: "fill" })
    .blur(9)
    .modulate({ saturation: 1.7 })
    .linear(0.62, 4)
    .webp({ quality: 92 })
    .toBuffer();
  glows.set(work.slug, `data:image/webp;base64,${image.toString("base64")}`);
}

/** Sketch A's light: by night the colors as they are, by day as thin as watercolor. */
let lights = "";
for (const { work } of entries) {
  const small = readdirSync(join(ROOT, "src/assets/works"))
    .filter((f) => f.startsWith(`${work.slug}-`))
    .sort()[0];
  const wash = async (saturation: number, scale: number, lift: number) => {
    if (!small || !placeholders.has(work.slug))
      return `linear-gradient(165deg, color-mix(in oklab, ${work.accent} ${lift ? "48%, #fff" : "62%, #000"}), color-mix(in oklab, ${work.accent} ${lift ? "26%, #fff" : "30%, #000"}))`;
    const image = await sharp(read(`src/assets/works/${small}`))
      .resize(48, 72, { fit: "fill" })
      .blur(9)
      .modulate({ saturation })
      .linear(scale, lift)
      .webp({ quality: 92 })
      .toBuffer();
    return `url(data:image/webp;base64,${image.toString("base64")})`;
  };
  const at = `[data-glow="${work.slug}"]`;
  lights += `${at}{background-image:${await wash(2.4, 0.5, 132)}}@media(prefers-color-scheme:dark){${at}{background-image:${await wash(1.7, 0.62, 0)}}}`;
}

const fallbacks = readFileSync(
  join(
    OUT,
    "assets",
    readdirSync(join(OUT, "assets")).find((f) => /^root-.*\.css$/.test(f)) ??
      "",
  ),
  "utf8",
).match(/@font-face\{[^}]*Ubuntu fallback[^}]*\}/g);

const CJK =
  /[\u3000-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/;
const RANGE =
  "unicode-range:U+3000-30FF,U+3400-4DBF,U+4E00-9FFF,U+F900-FAFF,U+FF00-FFEF";
const squeeze = (path: string) =>
  readFileSync(join(ROOT, path), "utf8")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
const sha = (body: string) =>
  `'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`;

for (const d of directions) {
  const base = `/${d.id}/`;
  const inline = `${squeeze("lab/head.js")}${"eg".includes(d.id) ? `\n${squeeze(`art/sketch/${d.id}.js`)}` : ""}`;
  const pages: ArtPage[] = d.pages({ base, asset });
  const html = pages.map((p) => p.html).join("");
  const text = html.replace(/<[^>]+>/g, "").replaceAll("&amp;", "&");
  const chars = {
    latin: [...new Set(text)].filter((c) => !CJK.test(c)).join(""),
    ja: [...new Set(text)].filter((c) => CJK.test(c)).join(""),
    zh: [...html.matchAll(/lang="zh-Hans"[^>]*>([^<]*)/g)]
      .map(([, t]) => t)
      .join(""),
  };
  const urls: Partial<Record<FaceName, string>> = {};
  const css: string[] = [];
  for (const name of d.faces) {
    const face: Face = faces[name];
    const url = emit(
      `${d.id}-${name}.woff2`,
      await subsetFont(readFileSync(face.file), chars[face.text], {
        targetFormat: "woff2",
        keepFeatures: ["halt", "kern", "palt", "liga", "vert"],
      }),
    );
    urls[name] = url;
    css.push(
      `@font-face{font-family:"${face.family}";font-display:block;${face.css};${face.text === "latin" ? "" : `${RANGE};`}src:url("${url}") format("woff2")}`,
    );
  }
  const style = transform({
    filename: "style.css",
    minify: true,
    exclude: Features.LightDark,
    code: Buffer.from(
      `${css.join("")}${(fallbacks ?? []).join("")}${read("art/base.css")}${d.sketch ? `${read("art/sketch/base.css")}${read(`art/sketch/${d.id}.css`)}${"aeg".includes(d.id) ? lights : ""}` : `${read(`art/${d.id}/style.css`)}${d.id === "h" ? lights : ""}`}`,
    ),
  }).code.toString();

  let script = "";
  if (!d.sketch) script = await bundle();
  async function bundle() {
    const data = emit(
      `${d.id}.json`,
      JSON.stringify(
        Object.fromEntries(
          pages.map((p) => [p.path, { title: p.title, html: p.html }]),
        ),
      ),
    );
    const { output } = (await build({
      configFile: false,
      root: ROOT,
      logLevel: "warn",
      define: {
        __PAGES__: JSON.stringify(data),
        __BASE__: JSON.stringify(base),
      },
      build: {
        write: false,
        assetsDir: FILES.slice(1, -1),
        modulePreload: false,
        rolldownOptions: { input: join(ROOT, `art/${d.id}/main.ts`) },
      },
    })) as Rolldown.RolldownOutput;
    return emit(`${d.id}.js`, output[0].code);
  }

  // WebKit moves things in a view transition with a style sheet of its own, and a policy that only allows hashes refuses it.
  const styles = "eg".includes(d.id) ? "'unsafe-inline'" : sha(style);
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' ${sha(inline)}; style-src 'self' ${styles}; style-src-attr 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; object-src 'none'"/>`;
  for (const page of pages) {
    const preloads = [...new Set(page.fonts)]
      .map(
        (f) =>
          `<link rel="preload" as="font" type="font/woff2" crossorigin href="${urls[f as FaceName]}"/>`,
      )
      .join("");
    const file = join(
      OUT,
      d.id,
      page.path ? `${page.path}.html` : "index.html",
    );
    mkdirSync(resolve(file, ".."), { recursive: true });
    writeFileSync(
      file,
      `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/>${csp}<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/><title>${esc(page.title)}</title><meta name="description" content="${esc(tagline)}"/><meta name="robots" content="noindex"/><meta name="referrer" content="same-origin"/><meta name="theme-color" media="(prefers-color-scheme: light)" content="${d.theme.light}" data-theme="light"/><meta name="theme-color" media="(prefers-color-scheme: dark)" content="${d.theme.dark}" data-theme="dark"/>${preloads}${script && `<script type="module" async src="${script}"></script>`}<style>${style}</style><script>${inline}</script><link rel="icon" type="image/svg+xml" href="/favicon.svg"/></head><body><a href="#main" class="skip">Skip to content</a>${d.extra?.() ?? ""}<div data-layer>${page.html}</div>${d.toggle ? '<button type="button" class="toggle" data-theme-toggle aria-label="Switch between light and dark"></button>' : ""}</body></html>`,
    );
  }
}
console.log("art: built");
