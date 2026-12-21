import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { FontaineTransform } from "fontaine";
import { Features } from "lightningcss";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { manifest, paletteColor, robots, sitemap } from "./src/build/pages.ts";
import { load } from "./src/content/load.ts";
import { content } from "./src/content/plugin.ts";
import { cssSprings } from "./src/lib/motion.ts";

/**
 * Serves and emits the files the app cannot write at runtime: the manifest, the sitemap and robots.txt, generated from the same data as the site (src/build/pages.ts).
 * In preview, it also answers a path with no file the way the host does: with 404.html and status 404.
 */
function siteFiles(): Plugin {
  const generated = {
    "/manifest.webmanifest": {
      type: "application/manifest+json",
      body: manifest,
    },
    "/sitemap.xml": { type: "application/xml", body: sitemap },
    "/robots.txt": { type: "text/plain", body: robots },
  };

  return {
    name: "site-files",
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
    configurePreviewServer(server) {
      const { root, environments } = server.config;
      const dir = resolve(root, environments.client?.build.outDir ?? "");
      server.middlewares.use((req, res, next) => {
        // React Router prerenders the pages through this server, before 404.html exists.
        if (process.env.IS_RR_BUILD_REQUEST === "yes") return next();
        const { pathname } = new URL(req.url ?? "/", "http://localhost");
        const file = join(dir, decodeURIComponent(pathname));
        const page = pathname.endsWith("/") ? join(file, "index.html") : file;
        if (existsSync(page) || existsSync(`${file}.html`)) return next();
        res.statusCode = 404;
        res.setHeader("Content-Type", "text/html");
        res.end(readFileSync(join(dir, "404.html")));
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
    siteFiles(),
    // The React Router plugin builds the app; the unit tests import modules without it.
    !process.env.VITEST && reactRouter(),
    tailwindcss(),
  ],
  define: {
    __PALETTE__: JSON.stringify({
      background: paletteColor("background"),
      foreground: paletteColor("foreground"),
      accent: paletteColor("accent"),
    }),
    __SITE_DESCRIPTION__: JSON.stringify(load().tagline),
    __SPRINGS__: JSON.stringify(cssSprings()),
  },
  css: {
    lightningcss: {
      // The minifier would rewrite light-dark() into variables that only work where it also sees color-scheme declared.
      // The palette relies on native light-dark(); where it is unsupported, each registered palette color falls back to its @property initial value, which is the dark theme's color.
      exclude: Features.LightDark,
    },
  },
  resolve: {
    tsconfigPaths: true,
  },
  // The dependency scan starts from these files, so the development server finds every dependency before the first page loads, instead of reloading that page when a route imports a new one.
  optimizeDeps: {
    entries: ["src/app/**/*.tsx", "src/pages/**/*.tsx"],
  },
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
