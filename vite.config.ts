import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { FontaineTransform } from "fontaine";
import { Features } from "lightningcss";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { load } from "./src/content/load.ts";
import { content } from "./src/content/plugin.ts";
import {
  origin,
  pageFile,
  pages,
  siteTitle,
  workPath,
} from "./src/data/site.ts";
import { cssSprings } from "./src/lib/motion.ts";

const STYLES = resolve(import.meta.dirname, "src/styles/index.css");
// Output directory of the server (prerender) build.
// It is not deployed: the build runs it once to write the HTML pages into dist/.
const PRERENDER_OUT = resolve(import.meta.dirname, "node_modules/.prerender");

/**
 * A palette color's value in each theme (--color-<name>), read from src/styles/index.css.
 * DESIGN.md defines the palette there and nowhere else, but the browser-UI colors in the document head and the sky shader's colors must be literal values.
 * So they are read from the stylesheet at build time instead of copied by hand, and a renamed token fails the build instead of leaving the address bar or the sky the wrong color.
 */
function paletteColor(name: string): { dark: string; light: string } {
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

const manifest = () => {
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

/**
 * Every page of the site.
 * The work pages are derived from the collection, so every work is in the sitemap and gets a prerendered file, and a renamed slug leaves no old URL in the sitemap.
 */
const everyPage = (): { path: string; priority: string }[] => [
  ...pages,
  ...load().collection.categories.flatMap((category) =>
    category.works.map((work) => ({
      path: workPath(work.slug),
      priority: "0.6",
    })),
  ),
];

const sitemap = () => {
  const lines = everyPage().map(
    ({ path, priority }) =>
      `  <url><loc>${origin}${path === "/" ? "" : path}</loc><priority>${priority}</priority></url>`,
  );
  return `<?xml version="1.0" encoding="UTF-8" ?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${lines.join("\n")}\n</urlset>\n`;
};

const robots = () =>
  `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;

/**
 * The response headers.
 * The site loads no third-party resources (lighthouserc.json asserts a third-party count of zero), so the CSP allows same-origin sources only.
 * The one inline script (it sets the theme before first paint) and the one inline stylesheet (inlineStyles) are each allowed by hash.
 * The hash is computed from the built HTML, not written by hand, so an edit cannot leave a stale hash that blocks the theme script or the stylesheet.
 *
 * Besides that stylesheet, the only inline styles allowed are style attributes: the prerendered markup carries them (a cover's aspect ratio, a work's accent, an entrance animation's delay).
 * Any other <style> element is blocked.
 * Styles set by a script go through the CSSOM (`el.style`), which the CSP does not restrict.
 */
function headers(html: string): string {
  const inlineHash = (tag: "script" | "style") => {
    const inline = [
      ...html.matchAll(
        new RegExp(`<${tag}(?![^>]*\\ssrc=)[^>]*>([\\s\\S]*?)</${tag}>`, "g"),
      ),
    ];
    if (inline.length !== 1)
      throw new Error(
        `site-metadata: expected exactly one inline ${tag} in the shell, found ${inline.length}`,
      );
    return createHash("sha256")
      .update(inline[0]?.[1] ?? "", "utf8")
      .digest("base64");
  };

  const csp = [
    "default-src 'self'",
    `script-src 'self' 'sha256-${inlineHash("script")}'`,
    `style-src 'self' 'sha256-${inlineHash("style")}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    // The site never passes a string to innerHTML or another DOM sink: the page is React and a shader, and neither writes markup.
    // With this directive such a call throws, so DOM-sink XSS is blocked by the browser instead of having to be audited for.
    "require-trusted-types-for 'script'",
    // No upgrade-insecure-requests: every URL the site emits is relative and same-origin, so it would change nothing in production.
    // Over http://localhost, engines that do not exempt loopback would upgrade.
    // the preview's own asset URLs to https, where they fail to load;
    // tests/shell.spec.ts catches that.
  ].join("; ");

  // All three Cross-Origin-* headers are set, not just one.
  // The site loads no cross-origin resources, so they cost nothing, and a cross-origin resource added later fails to load instead of shipping unnoticed.
  return `/*
  Content-Security-Policy: ${csp}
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
}

/**
 * Inline the stylesheet into the page.
 * A prerendered page waits only on the stylesheet for its first paint, and on a phone that extra request costs more than sending these few kilobytes with every page.
 */
function inlineStyles(dist: string, shell: string): string {
  const link = shell.match(/<link rel="stylesheet"[^>]*href="\/([^"]+)"[^>]*>/);
  if (!link?.[1] || shell.split('rel="stylesheet"').length !== 2)
    throw new Error("site-metadata: expected exactly one stylesheet to inline");
  const file = resolve(dist, link[1]);
  const css = readFileSync(file, "utf8").trim();
  if (css.includes("</style"))
    throw new Error("site-metadata: the stylesheet would close its own tag");
  rmSync(file);
  return shell.replace(link[0], () => `<style>${css}</style>`);
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Prerender every page to its own HTML file, so the response already contains the page: it is readable at once on a slow phone, and complete where scripts never run.
 * The client build's index.html is the template each page is inserted into; the server build is the same app, rendered here once per page (src/app/prerender.tsx).
 *
 * A file per page also allows a real 404: with a 404.html and no catch-all rewrite, the host answers a path it has no file for with that page and status 404.
 */
async function writePages(dist: string): Promise<void> {
  const { render, textFontUrl } = (await import(
    pathToFileURL(resolve(PRERENDER_OUT, "prerender.js")).href
  )) as typeof import("./src/app/prerender.tsx");
  const shell = inlineStyles(
    dist,
    readFileSync(resolve(dist, "index.html"), "utf8"),
  );

  const fill = (part: string | RegExp, into: string, what: string) => {
    if (into.search(part) === -1)
      throw new Error(`site-metadata: the shell has no ${part} to fill`);
    return into.replace(part, () => what);
  };
  const write = async (path: string, file: string, canonical: boolean) => {
    const { html, title } = await render(path);
    // The CSP allows one inline script, by hash: the one in index.html.
    if (html.includes("<script"))
      throw new Error(`site-metadata: ${path} renders a script of its own`);
    let page = fill(
      '<div id="root"></div>',
      shell,
      `<div id="root">${html}</div>`,
    );
    page = fill(
      /<title>[^<]*<\/title>/,
      page,
      `<title>${escapeHtml(title)}</title>`,
    );
    // Request what the page shows before the scripts.
    // The scripts load at the same priority as the page's main image and its text font, and a connection serves requests of equal priority in the order they were made, which in index.html's own order is scripts first.
    // The preload carries the image's srcset and sizes, so it requests the same file the <img> will choose.
    const img = html.match(/<img[^>]*fetchpriority="high"[^>]*>/i)?.[0];
    const attr = (name: string) =>
      img?.match(new RegExp(` ${name}="([^"]+)"`, "i"))?.[1];
    const [srcset, sizes] = [attr("srcset"), attr("sizes")];
    if (img && (!srcset || !sizes))
      throw new Error(`site-metadata: ${path}'s main image has no srcset`);
    const first = [
      img &&
        `<link rel="preload" as="image" fetchpriority="high" imagesrcset="${srcset}" imagesizes="${sizes}" />`,
      `<link rel="preload" as="font" type="font/woff2" crossorigin href="${textFontUrl}" />`,
    ].filter(Boolean);
    page = fill(
      '<script type="module"',
      page,
      `${first.join("\n      ")}\n      <script type="module"`,
    );
    if (canonical)
      page = fill(
        "</head>",
        page,
        `    <link rel="canonical" href="${origin}${path}" />\n    </head>`,
      );
    const to = resolve(dist, file);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, page);
  };

  for (const { path } of everyPage()) await write(path, pageFile(path), true);
  await write("/404", "404.html", false);

  writeFileSync(resolve(dist, "_headers"), headers(shell));
}

/**
 * The site's name is defined once in src/data/site.ts, its colors in src/styles/index.css, and its description and works in README.md.
 * This plugin copies them into the outputs the app cannot write at runtime: the HTML a reader or a crawler gets before any JavaScript runs, the manifest, the sitemap, robots.txt and the response headers.
 * These outputs therefore cannot differ from the site itself.
 */
function siteMetadata(): Plugin {
  const generated = {
    "/manifest.webmanifest": {
      type: "application/manifest+json",
      body: manifest,
    },
    "/sitemap.xml": { type: "application/xml", body: sitemap },
    "/robots.txt": { type: "text/plain", body: robots },
  };

  return {
    name: "site-metadata",
    // A placeholder with no value fails the build.
    // Otherwise a typo in index.html would ship the literal text __SITE_TITLE__ to every crawler without any error.
    transformIndexHtml: {
      order: "pre",
      handler: (html) => {
        const { dark, light } = paletteColor("background");
        const values: Record<string, string> = {
          __SITE_TITLE__: siteTitle,
          __SITE_DESCRIPTION__: escapeHtml(load().tagline),
          __SITE_ORIGIN__: origin,
          __BACKGROUND_DARK__: dark,
          __BACKGROUND_LIGHT__: light,
          __SPRINGS__: cssSprings(),
        };
        return html.replace(/__[A-Z_]+__/g, (name) => {
          const value = values[name];
          if (value === undefined)
            throw new Error(`site-metadata: nothing to put in ${name}`);
          return value;
        });
      },
    },
    configureServer(server) {
      for (const [path, file] of Object.entries(generated)) {
        server.middlewares.use(path, (_req, res) => {
          res.setHeader("Content-Type", file.type);
          res.end(file.body());
        });
      }
    },
    generateBundle() {
      if (this.environment.name !== "client") return;
      for (const [path, file] of Object.entries(generated)) {
        this.emitFile({
          type: "asset",
          fileName: path.slice(1),
          source: file.body(),
        });
      }
    },
    // The pages are written from the built index.html, and the CSP hashes that file's inline script, so both run after the client build has written it to disk.
    async buildApp(builder) {
      const { client, ssr } = builder.environments;
      if (!client || !ssr)
        throw new Error(
          "site-metadata: the client or ssr environment is missing",
        );
      await builder.build(client);
      await builder.build(ssr);
      await writePages(resolve(client.config.root, client.config.build.outDir));
    },
    // The host answers a path it has no file for with 404.html.
    // The preview server would answer it with the home page, and the script would then hydrate that markup as a different page.
    configurePreviewServer(server) {
      return () =>
        server.middlewares.use((req, res, next) => {
          const asked = new URL(req.originalUrl ?? "/", origin).pathname;
          const fellBack = req.url === "/index.html" && asked !== req.url;
          if (!fellBack || asked === "/") return next();
          const { root, build } = server.config;
          res.statusCode = 404;
          res.setHeader("Content-Type", "text/html");
          res.end(readFileSync(resolve(root, build.outDir, "404.html")));
        });
    },
  };
}

export default defineConfig({
  plugins: [
    // Before tailwindcss(), which inlines the @import rules: fontaine then sees each subset's @font-face and writes one fallback per subset.
    FontaineTransform.vite({
      fallbacks: {
        Ubuntu: ["Arial", "Liberation Sans", "Arimo"],
        "Ubuntu Mono": ["Courier New", "Liberation Mono", "Cousine"],
      },
      // The CJK faces fall back to the system CJK fonts in --font-sans, not to Arial.
      skipFontFaceGeneration: (name) => !name.startsWith("Ubuntu"),
    }),
    content(),
    siteMetadata(),
    react(),
    tailwindcss(),
  ],
  define: {
    __PALETTE__: JSON.stringify({
      background: paletteColor("background"),
      foreground: paletteColor("foreground"),
      accent: paletteColor("accent"),
    }),
  },
  css: {
    lightningcss: {
      // The minifier would rewrite light-dark() into variables that only work where it also sees color-scheme declared.
      // The palette relies on native light-dark(); where it is unsupported, each registered palette color falls back to its @property initial value, which is the dark theme's color.
      exclude: Features.LightDark,
    },
  },
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "src"),
    },
  },
  environments: {
    ssr: {
      build: {
        outDir: PRERENDER_OUT,
        copyPublicDir: false,
        rolldownOptions: { input: "src/app/prerender.tsx" },
      },
    },
  },
  // Every environment, not the client alone (siteMetadata's buildApp)
  builder: {},
  server: {
    watch: {
      // .direnv symlinks the flake's inputs (all of nixpkgs) into the tree,
      // and the watcher follows symlinks: crawling them delays the dev
      // server's start. None of these directories holds source files.
      ignored: [
        "**/.direnv/**",
        "**/.lighthouseci/**",
        "**/dist/**",
        "**/playwright-report/**",
      ],
    },
  },
  test: {
    include: ["{scripts,src}/**/*.test.{ts,tsx}"],
  },
});
