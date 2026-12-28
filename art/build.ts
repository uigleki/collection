/**
 * Builds the three art directions into dist/client/1, /2 and /3, and the sketches into /a to /g, and what became of them into /h to /m.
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
import { pages as falling } from "./i/page.ts";
import { pages as landing } from "./j/page.ts";
import { pages as coming } from "./k/page.ts";
import { pages as whole } from "./l/page.ts";
import { pages as grounded } from "./m/page.ts";
import { COLUMNS, keys, sheet } from "./m/tiles.ts";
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
  {
    id: "i",
    pages: falling,
    faces: ["300", "400", "jpLight", "jp", "sc"],
    theme: { light: "#ffffff", dark: "#070709" },
    toggle: false,
    extra: () =>
      `<div id="glow" aria-hidden="true">${entries.map(({ work }) => `<i data-glow="${work.slug}" hidden></i>`).join("")}</div>`,
  },
  {
    id: "j",
    pages: landing,
    faces: ["300", "400", "jpLight", "jp", "sc"],
    theme: { light: "#ffffff", dark: "#070709" },
    toggle: false,
    extra: () =>
      `<div id="glow" aria-hidden="true">${entries.map(({ work }) => `<i data-glow="${work.slug}" hidden></i>`).join("")}</div>`,
  },
  {
    id: "k",
    pages: coming,
    faces: ["300", "400", "jpLight", "jp", "sc"],
    theme: { light: "#ffffff", dark: "#070709" },
    toggle: false,
    extra: () =>
      `<div id="glow" aria-hidden="true">${entries.map(({ work }) => `<i data-glow="${work.slug}" hidden></i>`).join("")}</div>`,
  },
  {
    id: "l",
    pages: whole,
    faces: ["300", "400", "jpLight", "jp", "sc"],
    theme: { light: "#ffffff", dark: "#070709" },
    toggle: false,
    extra: () =>
      `<div id="glow" aria-hidden="true">${entries.map(({ work }) => `<i data-glow="${work.slug}" hidden></i>`).join("")}</div>`,
  },
  {
    id: "m",
    pages: grounded,
    faces: ["300", "400", "jpLight", "jp", "sc"],
    theme: { light: "#ecedf2", dark: "#17181f" },
    toggle: false,
    extra: () =>
      `<div id="glow" aria-hidden="true" data-columns="${COLUMNS}" data-light="${sheets.light}" data-dark="${sheets.dark}">${keys.map((key, n) => `<i data-glow="${key}" style="--x:${n % COLUMNS};--y:${Math.floor(n / COLUMNS)}" hidden></i>`).join("")}<b class="moon"></b></div>`,
  },
];

/** Direction M's ground (m/tiles.ts). */
const sheets = {
  light: emit("m-light.webp", await sheet(false)),
  dark: emit("m-dark.webp", await sheet(true)),
};
const lay = `#glow{--sheet:url("${sheets.light}");--columns:${COLUMNS};--rows:${Math.ceil(keys.length / COLUMNS)}}@media(prefers-color-scheme:dark){#glow{--sheet:url("${sheets.dark}")}}`;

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

/**
 * Direction I's light. Every work gets the same brightness, whatever its cover's: text stands on it.
 * The home page's is one long picture of all of them, softened as a whole and only then cut up, so that no cut shows.
 */
let sky = "";
{
  const W = 24;
  const H = 32;
  const night = "@media(prefers-color-scheme:dark)";
  for (const dark of [false, true]) {
    const paper = dark ? [7, 7, 9] : [255, 255, 255];
    const wash = async (work: (typeof entries)[number]["work"]) => {
      const small = readdirSync(join(ROOT, "src/assets/works"))
        .filter((f) => f.startsWith(`${work.slug}-`))
        .sort()[0];
      const source =
        small && placeholders.has(work.slug)
          ? sharp(read(`src/assets/works/${small}`))
          : sharp({
              create: {
                width: W,
                height: H,
                channels: 3,
                background: work.accent,
              },
            });
      const { data } = await source
        .removeAlpha()
        .resize(W, H, { fit: "fill" })
        .blur(4.5)
        .modulate({ saturation: placeholders.has(work.slug) ? 1.9 : 1 })
        .raw()
        .toBuffer({ resolveWithObject: true });
      const luma = (i: number) =>
        0.3 * (data[i] ?? 0) +
        0.59 * (data[i + 1] ?? 0) +
        0.11 * (data[i + 2] ?? 0);
      let mean = 0;
      for (let i = 0; i < data.length; i += 3) mean += luma(i) / (W * H);
      // The color of every point, at a brightness near the one all works share.
      return Uint8Array.from(data, (v, i) => {
        const at = luma(i - (i % 3));
        const to = (dark ? 34 : 214) + (at - mean) * (dark ? 0.16 : 0.18);
        const color = (v - at) * (dark ? 0.5 : 0.62);
        return Math.max(0, Math.min(255, to + color));
      });
    };
    const png = async (data: Uint8Array, height: number) =>
      `url(data:image/webp;base64,${(
        await sharp(data, { raw: { width: W, height, channels: 3 } })
          .webp({ quality: 94 })
          .toBuffer()
      ).toString("base64")})`;
    const washes = await Promise.all(entries.map(({ work }) => wash(work)));
    const all = new Float64Array(W * H * 3 * (entries.length + 2));
    for (let i = 0; i < all.length; i++) {
      const n = Math.floor(i / (W * H * 3)) - 1;
      all[i] = washes[n]?.[i % (W * H * 3)] ?? paper[i % 3] ?? 0;
    }
    // Down the picture only: across it every wash is soft already.
    const row = W * 3;
    const rows = all.length / row;
    const R = 13;
    const soft = Uint8Array.from(all, (_, i) => {
      const y = Math.floor(i / row);
      let sum = 0;
      let weight = 0;
      for (let k = -R; k <= R; k++) {
        const w = R + 1 - Math.abs(k);
        const at = Math.max(0, Math.min(rows - 1, y + k));
        sum += w * (all[at * row + (i % row)] ?? 0);
        weight += w;
      }
      return sum / weight;
    });
    let css = "";
    for (const [n, name] of [
      ".dawn",
      ...entries.map((_, i) => `[data-sky="${i + 1}"]`),
      ".dusk",
    ].entries()) {
      // Neighbors share the row of points between them.
      const from = n * H * row;
      const to = Math.min(soft.length, from + (H + 1) * row);
      css += `.sky ${name}{background-image:${await png(soft.slice(from, to), (to - from) / row)}}`;
    }
    for (const [n, { work }] of entries.entries())
      css += `[data-glow="${work.slug}"]{background-image:${await png(washes[n] ?? new Uint8Array(), H)}}`;
    sky += dark ? `${night}{${css}}` : css;
  }
}

/** Direction K's ground: each cover on its own, as soft as frosted glass, and never so dark or so light that what is written on it cannot be read. */
let ground = "";
{
  const SIDE = 32;
  for (const { work } of entries) {
    const small = readdirSync(join(ROOT, "src/assets/works"))
      .filter((f) => f.startsWith(`${work.slug}-`))
      .sort()[0];
    // Without a cover, the plate that stands in for it.
    const plate = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}"><defs><linearGradient id="a" x2=".5" y2="1"><stop stop-color="#fff" stop-opacity=".45"/><stop offset=".5" stop-color="${work.accent}" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient></defs><rect width="100%" height="100%" fill="${work.accent}"/><rect width="100%" height="100%" fill="url(#a)"/></svg>`;
    const { data } = await sharp(
      small && placeholders.has(work.slug)
        ? read(`src/assets/works/${small}`)
        : Buffer.from(plate),
    )
      .removeAlpha()
      .resize(SIDE, SIDE, { fit: "fill" })
      .blur(3.6)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const luma = (i: number) =>
      0.3 * (data[i] ?? 0) +
      0.59 * (data[i + 1] ?? 0) +
      0.11 * (data[i + 2] ?? 0);
    // How light it is, and how much light and color there is in it: covers differ far more in this than grounds may.
    let mean = 0;
    let spread = 0;
    let color = 0;
    const count = SIDE * SIDE;
    for (let i = 0; i < data.length; i += 3) mean += luma(i) / count;
    for (let i = 0; i < data.length; i += 3) {
      spread += Math.abs(luma(i) - mean) / count;
      for (const c of [0, 1, 2])
        color += Math.abs((data[i + c] ?? 0) - luma(i)) / 3 / count;
    }
    const near = (want: number, is: number, [low, high]: [number, number]) =>
      Math.max(low, Math.min(high, want / Math.max(1, is)));
    const tone = async (middle: number, light: number, tint: number) => {
      const contrast = near(light, spread, [0.25, 1.1]);
      const depth = near(tint, color, [0.45, 1.35]);
      const pixels = Uint8Array.from(data, (v, i) => {
        const at = luma(i - (i % 3));
        const to = middle + (at - mean) * contrast;
        return Math.max(0, Math.min(255, to + (v - at) * depth));
      });
      const image = await sharp(pixels, {
        raw: { width: SIDE, height: SIDE, channels: 3 },
      })
        .webp({ lossless: true })
        .toBuffer();
      return `[data-glow="${work.slug}"]{background-image:url(data:image/webp;base64,${image.toString("base64")})}`;
    };
    ground += `${await tone(208, 13, 19)}@media(prefers-color-scheme:dark){${await tone(50, 13, 18)}}`;
  }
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
      `${css.join("")}${(fallbacks ?? []).join("")}${read("art/base.css")}${d.sketch ? `${read("art/sketch/base.css")}${read(`art/sketch/${d.id}.css`)}${"aeg".includes(d.id) ? lights : ""}` : `${read(`art/${d.id}/style.css`)}${d.id === "h" ? lights : ""}${"ij".includes(d.id) ? sky : ""}${"kl".includes(d.id) ? ground : ""}${d.id === "m" ? lay : ""}`}`,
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
      worker: { format: "es" },
    })) as Rolldown.RolldownOutput;
    for (const one of output.slice(1))
      writeFileSync(
        join(OUT, one.fileName),
        one.type === "chunk" ? one.code : one.source,
      );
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
