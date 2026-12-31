import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Plugin } from "vite";
import { pageFile } from "./address.ts";
import type { site as Site } from "./site.ts";

const ENTRY = "src/client/main.ts";
const TYPES: Record<string, string> = {
  avif: "image/avif",
  html: "text/html",
  webmanifest: "application/manifest+json",
  webp: "image/webp",
  woff2: "font/woff2",
  xml: "application/xml",
};

/** The file an address asks for. */
const fileFor = (url = "/") => {
  const { pathname } = new URL(url, "http://localhost");
  return /\.\w+$/.test(pathname) ? pathname.slice(1) : pageFile(pathname);
};

/** The headers that `_headers` gives an address. Only what the file uses of the host's syntax is read: rules with an empty line between them, each for the addresses that begin with what is before its `*`. */
const headersFor = (rules: string, url = "/") =>
  new Headers(
    rules
      .trim()
      .split("\n\n")
      .map((rule) => rule.split(/\n\s+/))
      .filter(([path = ""]) => url.startsWith(path.replace("*", "")))
      .flatMap(([, ...lines]) =>
        lines.map((line): [string, string] => {
          const colon = line.indexOf(": ");
          return [line.slice(0, colon), line.slice(colon + 2)];
        }),
      ),
  );

/** Makes the site's files from the Markdown, the pages' templates and the styles: all at once for a build, and again after every change while developing. */
export function site(): Plugin {
  return {
    name: "site",
    config: () => ({
      appType: "custom",
      build: {
        outDir: "dist/client",
        modulePreload: false,
        rolldownOptions: { input: ENTRY },
      },
      worker: { format: "es" },
    }),
    async generateBundle(_, bundle) {
      const entry = Object.values(bundle).find(
        (one) => one.type === "chunk" && one.isEntry,
      );
      if (!entry) throw new Error("site: the client's code was not built");
      const { site } = await import("./site.ts");
      for (const [fileName, source] of await site(`/${entry.fileName}`))
        this.emitFile({ type: "asset", fileName, source });
    },
    configureServer(server) {
      let files: ReturnType<typeof Site> | undefined;
      const current = () => {
        files ??= server
          .ssrLoadModule("/src/site/site.ts")
          .then((m) =>
            (m.site as typeof Site)(
              `/${ENTRY}`,
              '<script type="module" src="/@vite/client"></script>',
            ),
          );
        return files;
      };
      server.watcher.on("all", (_, file) => {
        const path = file.slice(server.config.root.length + 1);
        const makes =
          /^(README\.md|docs\/\w+\.md|src\/(site|content|styles|assets)\/|src\/client\/head\.js)/;
        if (!makes.test(path)) return;
        files = undefined;
        // The Markdown is read by a module, which would not be run again by itself.
        server.environments.ssr.moduleGraph.invalidateAll();
        server.ws.send({ type: "full-reload" });
      });
      server.middlewares.use(async (req, res, next) => {
        if (!/^\/(?!@|src\/|node_modules\/)/.test(req.url ?? "")) return next();
        try {
          const all = await current();
          const name = fileFor(req.url);
          const page = name.endsWith(".html");
          const file =
            all.get(name) ?? (page ? all.get("404.html") : undefined);
          if (file === undefined) return next();
          if (!all.has(name)) res.statusCode = 404;
          res.setHeader(
            "Content-Type",
            TYPES[name.replace(/.*\./, "")] ?? "text/plain",
          );
          res.end(file);
        } catch (error) {
          files = undefined;
          next(error);
        }
      });
    },
    // Answers as the host does: with the headers in `_headers`, and with the 404 page for an address without a file.
    configurePreviewServer(server) {
      const { root, build } = server.config;
      const dir = resolve(root, build.outDir);
      server.middlewares.use((req, res, next) => {
        const rules = readFileSync(join(dir, "_headers"), "utf8");
        res.setHeaders(headersFor(rules, req.url));
        const name = decodeURIComponent(fileFor(req.url));
        if (existsSync(join(dir, name))) {
          if (name.endsWith(".html")) req.url = `/${name}`;
          return next();
        }
        res.statusCode = 404;
        res.setHeader("Content-Type", "text/html");
        res.end(readFileSync(join(dir, "404.html")));
      });
    },
  };
}
