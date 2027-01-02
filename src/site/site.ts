/** The whole site as files, ready to be served. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Features, transform } from "lightningcss";
import { pageFile } from "./address.ts";
import { render } from "./document.ts";
import { headers, manifest, robots, sitemap } from "./files.ts";
import { fonts } from "./fonts.ts";
import { COLUMNS, sheets } from "./lights.ts";
import { everyPage } from "./pages.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (path: string) => readFileSync(join(ROOT, path));
const STYLES = ["base", "ground", "home", "work", "text"];

/** A color of the style sheets in each theme. */
export function themed(css: string, name: string) {
  const [, light, dark] =
    css.match(
      new RegExp(
        `${name}:\\s*light-dark\\((#[0-9a-f]{6}),\\s*(#[0-9a-f]{6})\\)`,
      ),
    ) ?? [];
  if (!light || !dark) throw new Error(`site: the styles define no ${name}`);
  return { light, dark };
}

/** `script` is the address of the client's code; `live` is what a development server adds to a page. */
export async function site(script: string, live = "") {
  const files = new Map<string, string | Buffer>();
  const emit = (name: string, data: Buffer) => {
    const mark = createHash("sha256").update(data).digest("base64url");
    const file = `assets/${name.replace(/(\.\w+)$/, `-${mark.slice(0, 8)}$1`)}`;
    files.set(file, data);
    return `/${file}`;
  };
  const assets = new Map<string, string>();
  const asset = (file: string) => {
    const url =
      assets.get(file) ??
      emit(file.replace(/.*\//, ""), read(`src/assets/${file}`));
    assets.set(file, url);
    return url;
  };

  const pages = everyPage(asset);
  const [faces, lights] = await Promise.all([
    fonts(pages.map(({ html }) => html).join(""), emit),
    sheets(),
  ]);
  const light = emit("lights-day.webp", lights.light);
  const dark = emit("lights-night.webp", lights.dark);
  const own = STYLES.map((name) => read(`src/styles/${name}.css`)).join("");
  const night = `--sheet:url("${dark}")`;
  const css = `${faces.css}${own}:root{--sheet:url("${light}");--moon:url("${asset("moon.webp")}")}@media(prefers-color-scheme:dark){:root:not([data-theme=light]){${night}}}:root[data-theme=dark]{${night}}`;
  const style = transform({
    filename: "site.css",
    minify: true,
    // Written out for older browsers, light-dark() would follow the system and not the visitor's choice.
    exclude: Features.LightDark,
    code: Buffer.from(css),
  }).code.toString();
  // For the browser's own bars.
  const theme = themed(own, "--paper");

  const ground = `<div id="ground" aria-hidden="true" data-columns="${COLUMNS}" data-day="${light}" data-night="${dark}" style="--columns:${COLUMNS};--rows:${lights.rows}">${lights.keys.map((key, n) => `<i data-light="${key}" style="--x:${n % COLUMNS};--y:${Math.floor(n / COLUMNS)}" hidden></i>`).join("")}<b class="moon"></b></div>`;
  const shell = {
    style,
    head: `{${read("src/client/head.js")
      .toString()
      .replace(/^\s*\/\/.*\n/gm, "")
      .replace(/\n\s*/g, "\n")
      .trim()}}`,
    script,
    fonts: faces.first,
    theme,
    ground,
    live,
  };
  for (const page of pages)
    files.set(pageFile(page.path), render(page, pages, shell));
  files.set("manifest.webmanifest", manifest(theme.dark));
  files.set("sitemap.xml", sitemap(pages));
  files.set("robots.txt", robots);
  files.set("_headers", headers);
  return files;
}
