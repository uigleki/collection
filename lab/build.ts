/**
 * Builds the prototype into dist/client/lab/ and dist/client/lab-native/, beside the site itself.
 * Run after `vite build`.
 */
import { createHash } from "node:crypto";
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { FontaineTransform } from "fontaine";
import { Features } from "lightningcss";
import { spring } from "motion";
import subsetFont from "subset-font";
import { build, type Rolldown } from "vite";
import { paletteColor } from "../src/build/pages.ts";
import { cssSprings, MOVE } from "../src/lib/motion.ts";
import { documentFor, fullNight, pagesFor } from "./pages.ts";

const ROOT = resolve(import.meta.dirname, "..");
const OUT = join(ROOT, "dist/client");
const FILES = "/lab/a/";
const require = createRequire(import.meta.url);

mkdirSync(join(OUT, FILES), { recursive: true });
const hash = (data: string | Buffer) =>
  createHash("sha256").update(data).digest("base64url").slice(0, 8);
/** Writes a file under a name that changes with its content; returns its URL. */
function emit(name: string, data: string | Buffer): string {
  const url = `${FILES}${name.replace(/(\.\w+)$/, `-${hash(data)}$1`)}`;
  writeFileSync(join(OUT, url), data);
  return url;
}
const assets = new Map<string, string>();
const asset = (file: string) => {
  const known = assets.get(file);
  if (known) return known;
  const url = emit(file, readFileSync(join(ROOT, "src/assets/works", file)));
  assets.set(file, url);
  return url;
};

// ---- fonts: only the characters the pages show, found in the pages themselves, so a new title needs no extra step.

const variants = {
  lab: pagesFor("/lab/", asset),
  "lab-native": pagesFor("/lab-native/", asset),
};
const html = variants.lab.map((p) => p.html).join("");
const text = html.replace(/<[^>]+>/g, "").replaceAll("&amp;", "&");
const CJK =
  /[\u3000-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/;
const latin = [...new Set(text)].filter((c) => !CJK.test(c)).join("");
const cjkIn = (japanese: boolean) => {
  const set = new Set<string>();
  for (const [, lang, inner = ""] of html.matchAll(
    /lang="([^"]+)"[^>]*>((?:(?!<\/(?:h1|h3|span)>).)*)/gs,
  ))
    if ((lang === "ja") === japanese)
      for (const c of inner.replace(/<[^>]+>/g, ""))
        if (CJK.test(c)) set.add(c);
  return [...set].join("");
};
const ubuntu = (file: string) =>
  require.resolve(
    `@fontsource/${file.startsWith("ubuntu-mono") ? "ubuntu-mono" : "ubuntu"}/files/${file}.woff2`,
  );
const cjk = (region: string) =>
  join(ROOT, `src/assets/fonts/noto-sans-cjk-${region}-subset.woff2`);
const RANGE = "U+3000-30FF, U+3400-4DBF, U+4E00-9FFF, U+F900-FAFF, U+FF00-FFEF";
const faces = {
  "300": {
    file: ubuntu("ubuntu-latin-300-normal"),
    family: "Ubuntu",
    css: "font-weight:300",
    text: latin,
  },
  "400": {
    file: ubuntu("ubuntu-latin-400-normal"),
    family: "Ubuntu",
    css: "font-weight:400",
    text: latin,
  },
  "400i": {
    file: ubuntu("ubuntu-latin-400-italic"),
    family: "Ubuntu",
    css: "font-weight:400;font-style:italic",
    text: latin,
  },
  "500": {
    file: ubuntu("ubuntu-latin-500-normal"),
    family: "Ubuntu",
    css: "font-weight:500",
    text: latin,
  },
  mono: {
    file: ubuntu("ubuntu-mono-latin-400-normal"),
    family: "Ubuntu Mono",
    css: "font-weight:400",
    text: latin,
  },
  jp: {
    file: cjk("jp"),
    family: "CollectionCJK-JP",
    css: `font-weight:400 700;unicode-range:${RANGE}`,
    text: cjkIn(true),
  },
  sc: {
    file: cjk("sc"),
    family: "CollectionCJK",
    css: `font-weight:400 700;unicode-range:${RANGE}`,
    text: cjkIn(false),
  },
};
const fontUrls: Record<string, string> = {};
const fontFaces: string[] = [];
for (const [key, face] of Object.entries(faces)) {
  const data = await subsetFont(readFileSync(face.file), face.text, {
    targetFormat: "woff2",
    keepFeatures: ["halt", "kern", "palt", "liga"],
  });
  const url = emit(`${key}.woff2`, data);
  fontUrls[key] = url;
  fontFaces.push(
    `@font-face{font-family:"${face.family}";font-display:block;${face.css};src:url("${url}") format("woff2")}`,
  );
}

// ---- styles and scripts

const palette = {
  background: paletteColor("background"),
  foreground: paletteColor("foreground"),
  accent: paletteColor("accent"),
};
const pagesJson = (path: (p: string) => boolean) =>
  JSON.stringify(
    Object.fromEntries(
      variants.lab
        .filter((p) => path(p.path))
        .map((p) => [p.path, { title: p.title, html: p.html }]),
    ),
  );
const work = mkdtempSync(join(tmpdir(), "lab-"));
const site = readFileSync(join(ROOT, "src/styles/index.css"), "utf8")
  .replace(/@import "@fontsource[^;]+;/g, "")
  .replace(/@font-face\s*\{[^}]*\}/g, "")
  .replace(
    '@import "tailwindcss";',
    `@import "tailwindcss" source(none);\n@source "${ROOT}/lab/pages.ts";`,
  );
const [moveDuration, moveEasing] = String(
  spring({
    keyframes: [0, 1],
    stiffness: MOVE.stiffness,
    damping: MOVE.damping,
  }),
).split(/ (.*)/s);
const styles = join(ROOT, "lab/.generated.css");
writeFileSync(
  styles,
  `${site}\n${readFileSync(join(ROOT, "lab/lab.css"), "utf8")}\n:root{--move-duration:${moveDuration};--move-easing:${moveEasing}}`,
);

const bundle = async (input: string, extra: Record<string, string> = {}) => {
  const result = (await build({
    configFile: false,
    root: ROOT,
    logLevel: "warn",
    base: "/",
    plugins: [
      FontaineTransform.vite({
        fallbacks: { Ubuntu: ["Arial"], "Ubuntu Mono": ["Courier New"] },
      }),
      tailwindcss(),
    ],
    define: {
      __PALETTE__: JSON.stringify(palette),
      __FULL_NIGHT__: String(fullNight),
      ...extra,
    },
    css: { lightningcss: { exclude: Features.LightDark } },
    worker: { format: "es" },
    build: {
      write: false,
      assetsDir: FILES.slice(1, -1),
      modulePreload: false,
      assetsInlineLimit: 0,
      rolldownOptions: { input },
    },
  })) as Rolldown.RolldownOutput;
  for (const file of result.output)
    if (!file.fileName.endsWith(".css"))
      writeFileSync(
        join(OUT, file.fileName),
        file.type === "chunk" ? file.code : file.source,
      );
  return result.output;
};
const css = (await bundle(styles))
  .filter((f) => f.type === "asset" && f.fileName.endsWith(".css"))
  .map((f) => String((f as Rolldown.OutputAsset).source))
  .join("");
rmSync(styles);
rmSync(work, { recursive: true });
// The fallback faces fontaine measures from the original fonts come from the site's own build.
const fallbacks = readFileSync(
  join(
    OUT,
    "assets",
    (await import("node:fs"))
      .readdirSync(join(OUT, "assets"))
      .find((f) => /^root-.*\.css$/.test(f)) ?? "",
  ),
  "utf8",
).match(/@font-face\{[^}]*fallback[^}]*\}/g);
const style = `${fontFaces.join("")}${[...new Set(fallbacks)].join("")}${css}`;

const entry = (output: Rolldown.RolldownOutput["output"]) =>
  `/${output[0].fileName}`;
const scripts = {
  lab: entry(
    await bundle(join(ROOT, "lab/soft.ts"), {
      __PAGES__: JSON.stringify({
        works: emit(
          "works.json",
          pagesJson((p) => p !== ""),
        ),
        home: emit(
          "home.json",
          pagesJson((p) => p === ""),
        ),
      }),
    }),
  ),
  "lab-native": entry(await bundle(join(ROOT, "lab/native.ts"))),
};

// ---- pages

const inline = readFileSync(join(ROOT, "lab/head.js"), "utf8")
  .replace(/^\s*\/\/.*$/gm, "")
  .replace(/\s*\n\s*/g, "\n")
  .trim();
const sha = (body: string) =>
  `'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`;
const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' ${sha(inline)}; style-src 'self' ${sha(style)}; style-src-attr 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; object-src 'none'"/>`;
const springs = Object.entries(cssSprings())
  .map(([k, v]) => `${k}:${v}`)
  .join(";");

for (const [name, pages] of Object.entries(variants))
  for (const page of pages) {
    const head = [
      ...page.fonts.map(
        (f) =>
          `<link rel="preload" as="font" type="font/woff2" crossorigin href="${fontUrls[f]}"/>`,
      ),
      `<script type="module" async src="${scripts[name as keyof typeof scripts]}"></script>`,
      // A page the browser animates in must have its cover from the first frame.
      ...(name === "lab-native"
        ? ['<link rel="expect" href="#main" blocking="render"/>']
        : []),
    ].join("");
    const file = join(
      OUT,
      name,
      page.path ? `${page.path}.html` : "index.html",
    );
    mkdirSync(resolve(file, ".."), { recursive: true });
    writeFileSync(
      file,
      documentFor(page, {
        background: palette.background,
        springs,
        style,
        head,
        inline,
      }).replace("<!--csp-->", () => csp),
    );
  }

appendFileSync(
  join(OUT, "_headers"),
  `\n${FILES}*\n  Cache-Control: public, max-age=31536000, immutable\n`,
);
console.log("lab: built", Object.values(scripts).join(" "));
