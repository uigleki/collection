/**
 * Build-time code for the files around the prerendered pages: the page list, the manifest, the sitemap, robots.txt and the response headers.
 * Runs in Node only (vite.config.ts and react-router.config.ts); none of it is shipped to the browser.
 */
import { createHash } from "node:crypto";
import {
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { load } from "../content/load.ts";
import { origin, pageFile, pages, siteTitle, workPath } from "../data/site.ts";

const STYLES = resolve(import.meta.dirname, "../styles/index.css");

/**
 * A palette color's value in each theme (--color-<name>), read from src/styles/index.css.
 * DESIGN.md defines the palette there and nowhere else, but the browser-UI colors in the document head and the sky shader's colors must be literal values.
 * So they are read from the stylesheet at build time instead of copied by hand, and a renamed token fails the build instead of leaving the address bar or the sky the wrong color.
 */
export function paletteColor(name: string): { dark: string; light: string } {
  const css = readFileSync(STYLES, "utf8");
  const match = css.match(
    new RegExp(
      `--color-${name}:\\s*light-dark\\(\\s*(#[0-9a-f]{6})\\s*,\\s*(#[0-9a-f]{6})\\s*\\)`,
      "i",
    ),
  );
  if (!match?.[1] || !match[2])
    throw new Error(
      `no --color-${name}: light-dark(#rrggbb, #rrggbb) in index.css`,
    );
  return { light: match[1], dark: match[2] };
}

/**
 * Every page of the site.
 * The work pages are derived from the collection, so every work is in the sitemap and gets a prerendered file, and a renamed slug leaves no old URL in the sitemap.
 */
export const everyPage = (): { path: string; priority: string }[] => [
  ...pages,
  ...load().collection.categories.flatMap((category) =>
    category.works.map((work) => ({
      path: workPath(work.slug),
      priority: "0.6",
    })),
  ),
];

/** The path prerendered as 404.html, which the host serves for any path it has no file for. */
export const NOT_FOUND_PATH = "/404";

export const manifest = () => {
  const { dark } = paletteColor("background");
  return JSON.stringify(
    {
      id: "/",
      name: siteTitle,
      short_name: "Collection",
      description: load().tagline,
      start_url: "/",
      display: "standalone",
      theme_color: dark,
      background_color: dark,
      icons: [
        {
          src: "/favicon.svg",
          sizes: "any",
          type: "image/svg+xml",
          purpose: "any",
        },
      ],
    },
    null,
    2,
  );
};

export const sitemap = () => {
  const lines = everyPage().map(
    ({ path, priority }) =>
      `  <url><loc>${origin}${path === "/" ? "" : path}</loc><priority>${priority}</priority></url>`,
  );
  return `<?xml version="1.0" encoding="UTF-8" ?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${lines.join("\n")}\n</urlset>\n`;
};

export const robots = () =>
  `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;

/**
 * A page's Content-Security-Policy, as a <meta> element.
 * Every inline script differs per page (React Router writes each page's route data into one), so each page carries its own policy with the hash of each of its scripts.
 * A policy in a response header would need every page's hashes at once, and a header the host adds to each path could not cover 404.html, which it serves for any path.
 * frame-ancestors has no effect in a <meta> policy, so it is in the response headers (headers below).
 *
 * The only inline styles allowed are style attributes: the prerendered markup carries them (a cover's aspect ratio, a work's accent, an entrance animation's delay, the springs on <body>).
 * Styles set by a script go through the CSSOM (`el.style`), which the policy does not restrict.
 */
function cspMeta(html: string): string {
  const hashes = [
    ...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g),
  ].map(
    ([, body]) =>
      `'sha256-${createHash("sha256")
        .update(body ?? "", "utf8")
        .digest("base64")}'`,
  );
  const csp = [
    "default-src 'self'",
    `script-src 'self' ${hashes.join(" ")}`,
    "style-src 'self'",
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
    // No require-trusted-types-for: React renders the document's inline scripts, and when a hydration mismatch makes it render the document again on the client, it writes them through innerHTML.
  ].join("; ");
  return `<meta http-equiv="Content-Security-Policy" content="${csp}"/>`;
}

/**
 * The response headers.
 * All three Cross-Origin-* headers are set, not just one.
 * The site loads no cross-origin resources, so they cost nothing, and a cross-origin resource added later fails to load instead of shipping unnoticed.
 *
 * `! Link` removes the header Cloudflare Pages generates from each page's <link> elements.
 * It lists the modulepreloads but leaves out the fonts, because it skips links with a crossorigin attribute, so every script was requested before the fonts and the cover the first screen needs.
 */
const headers = `/*
  ! Link
  Content-Security-Policy: frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
  Cross-Origin-Resource-Policy: same-origin
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Permissions-Policy: camera=(), microphone=(), geolocation=(), browsing-topics=()

/assets/*
  Cache-Control: public, max-age=31536000, immutable
`;

/**
 * Runs after React Router has prerendered every page to <path>/index.html in the client build directory.
 * Moves each page to its pageFile, adds its Content-Security-Policy, and writes the response headers.
 * The SPA fallback page is removed: every path the site has is prerendered, and any other path gets 404.html.
 */
export function finishPages(client: string): void {
  const files = readdirSync(client, { recursive: true, encoding: "utf8" });
  for (const file of files.filter((f) => f.endsWith(".html"))) {
    const from = join(client, file);
    if (file === "__spa-fallback.html") {
      rmSync(from);
      continue;
    }
    const path = `/${dirname(file)}`.replace(/^\/\.$/, "/");
    const html = readFileSync(from, "utf8");
    const charset = html.match(/<meta charSet="[^"]*"\/>/i)?.[0];
    if (!charset) throw new Error(`site: ${file} has no charset meta`);
    const to = join(client, pageFile(path));
    writeFileSync(
      to,
      html.replace(charset, () => charset + cspMeta(html)),
    );
    if (to !== from) {
      rmSync(from);
      rmdirSync(dirname(from));
    }
  }
  renameSync(join(client, pageFile(NOT_FOUND_PATH)), join(client, "404.html"));
  writeFileSync(join(client, "_headers"), headers);
}
