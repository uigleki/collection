/** A page as a file: everything it needs for its first paint is in it or preloaded by it. */
import { createHash } from "node:crypto";
import { origin, siteTitle } from "./address.ts";
import { esc } from "./html.ts";
import type { Page } from "./pages.ts";
import { tagline } from "./shelf.ts";

export interface Shell {
  style: string;
  /** Runs in the head, before the first paint. */
  head: string;
  /** The module that does everything else. */
  script: string;
  /** Font files, those of the first screen. */
  fonts: string[];
  theme: { light: string; dark: string };
  ground: string;
  /** While developing, the server adds scripts of its own. */
  live?: string;
}

const hash = (body: string) =>
  `'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`;

/** Until the script runs, the browser itself fetches a page as soon as the finger is on its link. */
const AHEAD = JSON.stringify({
  prefetch: [
    {
      where: { href_matches: "/*" },
      eagerness: "moderate",
    },
  ],
});

/** All pages come with each, so that none of them is ever waited for. */
const others = (pages: readonly Page[], page: Page) =>
  JSON.stringify(
    Object.fromEntries(
      pages.flatMap(({ path, title, html, real }) =>
        real && path !== page.path ? [[path, { title, html }]] : [],
      ),
    ),
  ).replaceAll("<", "\\u003c");

export function render(page: Page, pages: readonly Page[], shell: Shell) {
  const { style, head, script, fonts, theme, ground, live = "" } = shell;
  const csp = [
    "default-src 'self'",
    `script-src 'self' ${hash(head)} ${hash(AHEAD)}`,
    `style-src 'self' ${hash(style)}`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:",
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
  ].join("; ");
  const url = `${origin}${page.path === "/" ? "/" : page.path}`;
  const about = page.real
    ? `<link rel="canonical" href="${url}"/><meta property="og:url" content="${url}"/>`
    : '<meta name="robots" content="noindex"/>';
  const color = (name: "light" | "dark") =>
    `<meta name="theme-color" media="(prefers-color-scheme: ${name})" content="${theme[name]}" data-theme="${name}"/>`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"/>${live ? "" : `<meta http-equiv="Content-Security-Policy" content="${csp}"/>`}<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/><title>${esc(page.title)}</title><meta name="description" content="${esc(tagline)}"/>${about}<meta property="og:title" content="${esc(page.title)}"/><meta property="og:site_name" content="${siteTitle}"/><meta property="og:description" content="${esc(tagline)}"/><meta property="og:type" content="website"/><meta property="og:image" content="${origin}/og.jpg"/><meta property="og:image:width" content="1200"/><meta property="og:image:height" content="630"/><meta name="twitter:card" content="summary_large_image"/><meta name="referrer" content="same-origin"/><meta name="color-scheme" content="light dark"/>${color("light")}${color("dark")}${fonts.map((f) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="${f}"/>`).join("")}${live}<script type="module" src="${script}"></script><style>${style}</style><script>${head}</script><script type="speculationrules">${AHEAD}</script><link rel="icon" type="image/svg+xml" href="/favicon.svg"/><link rel="manifest" href="/manifest.webmanifest"/></head>
<body><a href="#main" class="skip">Skip to content</a>${ground}<div data-layer>${page.html}</div><script type="application/json" id="pages">${others(pages, page)}</script></body></html>
`;
}
