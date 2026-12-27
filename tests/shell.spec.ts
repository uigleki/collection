import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { covers } from "../src/data/generated/covers.ts";
import { origin, pageFile, workPath } from "../src/data/site.ts";
import {
  expect,
  expectTheme,
  HOME,
  heading,
  NOT_FOUND,
  presetTheme,
  row,
  test,
} from "./helpers.ts";

// dist/client/ is what the preview server is already serving (see playwright.config).
const dist = (file: string) =>
  readFileSync(
    resolve(import.meta.dirname, "..", "dist", "client", file),
    "utf8",
  );

/**
 * The response headers are in dist/client/_headers, which only Cloudflare applies: vite preview ignores the file.
 * So these tests read the headers from the build and add them to the page responses themselves.
 * Otherwise a wrong header would fail only in production, unnoticed.
 */
test.describe("built site", () => {
  /** The headers in the `/*` section of _headers: sent with every page. */
  const edgeHeaders = () => {
    const lines = dist("_headers").split("\n");
    const start = lines.indexOf("/*");
    if (start === -1) throw new Error("no /* section in _headers");
    const headers: Record<string, string> = {};
    for (const line of lines.slice(start + 1)) {
      if (!line.startsWith("  ")) break; // the section ends at the next path
      if (line.startsWith("  !")) continue; // removes a header Cloudflare adds
      const at = line.indexOf(":");
      const name = line.slice(0, at).trim().toLowerCase();
      if (name) headers[name] = line.slice(at + 1).trim();
    }
    return headers;
  };

  /** A built page's Content-Security-Policy, from its <meta> element. */
  const pageCsp = (path: string) => {
    const csp = dist(pageFile(path)).match(
      /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/,
    )?.[1];
    if (!csp) throw new Error(`no Content-Security-Policy in ${path}`);
    return csp;
  };

  // A work page and the home page: together they use every kind of resource the Content-Security-Policy has to allow.
  const VISITS = ["/works/bakemonogatari", "/"] as const;

  test("the CSP has no 'unsafe-' source except for style attributes", () => {
    for (const path of VISITS) {
      const unsafe = pageCsp(path)
        .split("; ")
        .filter((directive) => directive.includes("'unsafe-"));
      expect(unsafe, path).toEqual(["style-src-attr 'unsafe-inline'"]);
    }
    expect(edgeHeaders()["content-security-policy"]).toBe(
      "frame-ancestors 'none'",
    );
  });

  test("pages load with no CSP violation under the production headers", async ({
    page,
  }) => {
    const violations: string[] = [];
    // Listen for the securitypolicyviolation event as well as the console: Firefox reports a blocked style neither to the console Playwright listens to nor as a pageerror.
    await page.exposeFunction("blocked", (what: string) => {
      violations.push(what);
    });
    await page.addInitScript(() =>
      document.addEventListener("securitypolicyviolation", (e) =>
        window.blocked(`${e.effectiveDirective} blocked ${e.blockedURI}`),
      ),
    );
    page.on("console", (m) => {
      if (/content security policy|trusted type|cross-origin/i.test(m.text()))
        violations.push(m.text());
    });
    page.on("pageerror", (e) => violations.push(String(e)));

    // Only the two document responses get the headers: the policy is sent with the document, and the browser applies it to everything the page loads.
    // Routing subresources too would race every navigation (requests still pending when the next goto starts are disposed before they can be fulfilled) and pass every chunk, font and cover through the driver for no benefit.
    await page.route(
      (url) => VISITS.some((path) => path === url.pathname),
      async (route) => {
        const response = await route.fetch();
        await route.fulfill({
          response,
          headers: { ...response.headers(), ...edgeHeaders() },
        });
      },
    );

    // One visit that uses everything the policy must allow: the inline theme script, the shader, the self-hosted fonts, the data: cover placeholders, the accent styles, and a cover transition.
    await page.goto(VISITS[0]);
    await expect(heading(page, "化物語")).toBeVisible();
    await page.goto(VISITS[1]);
    await expect(heading(page, HOME)).toBeVisible();
    await expect(page.locator("img").first()).toBeVisible();
    await row(page, "化物語").click();
    await expect(heading(page, "化物語")).toBeVisible();

    expect(violations).toEqual([]);
  });

  // A translation tool or extension that edits the text before hydration makes React render the whole document again on the client.
  test("a page whose text changed before hydration still renders", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      new MutationObserver((_, observer) => {
        const h1 = document.querySelector("h1");
        if (!h1) return;
        h1.append(" (translated)");
        observer.disconnect();
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto("/why");
    await page.waitForFunction(() => history.scrollRestoration === "manual");
    await expect(heading(page, "Why These Works")).toBeVisible();
  });

  test("every URL in sitemap.xml resolves to a page", async ({ page }) => {
    const paths = [...dist("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (m) => new URL(m[1] ?? "").pathname,
    );
    expect(paths.length).toBeGreaterThan(3);

    for (const path of paths) {
      await page.goto(path);
      await expect(heading(page, NOT_FOUND)).toHaveCount(0);
      await expect(page.locator("h1")).toBeVisible();
    }
  });

  test("each route's canonical link is its own URL", async ({ page }) => {
    await page.goto("/why");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `${origin}/why`,
    );
    await page.goto("/works/kantoku");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `${origin}/works/kantoku`,
    );
  });
});

/**
 * Every page is prerendered to its own HTML file at build time (react-router.config.ts), so it can be read before its script runs.
 * On a phone that can be seconds before the script has been parsed.
 */
test.describe("prerendered pages", () => {
  const PRERENDERED = [
    ["/", /^Perfect Collection$/],
    ["/works/bakemonogatari", /^化物語 — /],
    ["/works/kantoku", /^カントク — /],
    ["/why", / — Perfect Collection$/],
    ["/credits", /^Colophon — /],
  ] as const;

  // The build finds the cover by its fetchpriority attribute and adds no preload when it finds none, which is right only for a page without a cover.
  // So the pages that have one are listed from the cover data.
  test("every work page with a cover preloads it before the scripts", () => {
    expect(covers.length).toBeGreaterThan(0);
    for (const { slug } of covers) {
      const html = dist(pageFile(workPath(slug)));
      const beforeScripts = html.slice(0, html.indexOf("<script"));
      const preload = beforeScripts.match(
        /<link rel="preload" as="image"[^>]* imagesrcset="([^"]+)"/i,
      );
      const image = html.match(
        /<img[^>]* srcset="([^"]+)"[^>]* alt="Cover art of /i,
      );
      expect(image?.[1], `${slug}: cover image`).toContain(slug);
      expect(preload?.[1], `${slug}: preload`).toBe(image?.[1]);
    }
  });

  // Text whose font is not preloaded is first painted in a fallback font, then changes in front of the reader.
  // The files are compared by name: the stylesheet and the preloads name the same hashed file.
  test("every font on the first screen is preloaded", async ({ page }) => {
    for (const [path] of [
      ...PRERENDERED,
      ["/works/edith-finch"],
      ["/works/charlie-chocolate-factory"],
    ] as const) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const missing = await page.evaluate(() => {
        const preloaded = [
          ...document.querySelectorAll<HTMLLinkElement>(
            'link[rel="preload"][as="font"]',
          ),
        ].map((link) => new URL(link.href).pathname);
        const faces = [...document.styleSheets]
          .flatMap((sheet) => [...sheet.cssRules])
          .filter((rule) => rule instanceof CSSFontFaceRule)
          .map(({ style }) => ({
            family: style.getPropertyValue("font-family").replaceAll('"', ""),
            weight: style.getPropertyValue("font-weight"),
            style: style.getPropertyValue("font-style") || "normal",
            file: style.getPropertyValue("src").match(/[^/"(]+\.woff2/)?.[0],
          }));
        const texts = document.createTreeWalker(
          document.body,
          NodeFilter.SHOW_TEXT,
        );
        const found = new Set<string>();
        while (texts.nextNode()) {
          const text = texts.currentNode.textContent?.trim() ?? "";
          const element = texts.currentNode.parentElement;
          if (!text || !element?.checkVisibility()) continue;
          const { top, bottom } = element.getBoundingClientRect();
          if (bottom <= 0 || top >= window.innerHeight) continue;
          const css = getComputedStyle(element);
          const families = css.fontFamily.replaceAll('"', "").split(", ");
          const cjk = /[\u3000-\u9FFF\uFF00-\uFFEF]/.test(text);
          const family = cjk
            ? families.find((name) => name.startsWith("CollectionCJK"))
            : families[0];
          // Each family has one file per script; the preloaded one is Latin's.
          const files = faces.filter(
            (face) =>
              face.family === family &&
              (cjk ||
                (face.weight === css.fontWeight &&
                  face.style === css.fontStyle)),
          );
          if (
            !files.some(({ file }) =>
              preloaded.some((href) => file && href.endsWith(file)),
            )
          )
            found.add(`${family} ${css.fontWeight} ${css.fontStyle}: ${text}`);
        }
        return [...found];
      });
      expect(missing, path).toEqual([]);
    }
  });

  // The page can be read before its script has run, so it must be possible to leave it too.
  test("the back control works before the page's script runs", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/works/bakemonogatari");
    await page.getByRole("link", { name: "Back to the collection" }).click();
    await expect(heading(page, HOME)).toBeVisible();
    await context.close();
  });

  test("render with JavaScript disabled", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();

    const cover = page.waitForResponse(/\/assets\/bakemonogatari-[^/]*\.avif$/);
    await page.goto("/works/bakemonogatari");
    expect((await cover).ok()).toBe(true);
    await expect(page.getByAltText("Cover art of 化物語")).toHaveCSS(
      "opacity",
      "1",
    );

    for (const [path, title] of PRERENDERED) {
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
      await expect(page).toHaveTitle(title);
    }
    await context.close();
  });

  test("follow the system theme with JavaScript disabled", async ({
    browser,
  }) => {
    for (const theme of ["light", "dark"] as const) {
      const context = await browser.newContext({
        javaScriptEnabled: false,
        colorScheme: theme,
      });
      const page = await context.newPage();
      await page.goto("/");
      await expectTheme(page, theme);
      await context.close();
    }
  });

  for (const settings of [
    { theme: "dark", reducedMotion: "no-preference" },
    { theme: "light", reducedMotion: "reduce" },
  ] as const) {
    // One test per page, each with an empty cache: WebKit takes scripts an earlier page loaded from its memory cache, where page.route cannot hold them back.
    for (const [path] of [...PRERENDERED, ["/works/does-not-exist"] as const]) {
      test(`${path} hydrates in place with no React errors (${settings.theme})`, async ({
        page,
      }) => {
        const errors: string[] = [];
        // Only React's errors count: the missing page is requested on purpose, and the browser logs its 404 as a console error.
        const record = (text: string) => {
          if (/react|hydrat/i.test(text)) errors.push(text);
        };
        page.on("pageerror", (e) => record(String(e)));
        page.on("console", (m) => {
          if (m.type() === "error") record(m.text());
        });
        await page.emulateMedia({ reducedMotion: settings.reducedMotion });
        await presetTheme(page, settings.theme);

        // The page's scripts are held back until released, so the page can be inspected before hydration.
        const { promise: released, resolve: releaseScripts } =
          Promise.withResolvers<void>();
        await page.route(/\/assets\/[^/]*\.js$/, async (route) => {
          await released;
          await route.continue();
        });

        type Marked = HTMLElement & { marked?: boolean };
        const hydrated = (h1: Marked) =>
          Object.keys(h1).some((key) => key.startsWith("__react"));

        // Not "load": the scripts are being held back, and load waits on them.
        await page.goto(path, { waitUntil: "commit" });
        const h1 = page.locator("h1");
        await expect(h1).toBeVisible();
        expect(await h1.evaluate(hydrated)).toBe(false);
        await h1.evaluate((el: Marked) => {
          el.marked = true;
        });

        releaseScripts();
        await expect.poll(() => h1.evaluate(hydrated)).toBe(true);
        // React hydrated the existing h1 element instead of replacing it
        expect(await h1.evaluate((el: Marked) => el.marked)).toBe(true);
        expect(errors).toEqual([]);
      });
    }
  }

  test("declare their charset within the first 1024 bytes", () => {
    for (const [path] of PRERENDERED) {
      const file = pageFile(path);
      // The HTML spec has a browser determine the encoding from a page's first 1024 bytes, before parsing them.
      const firstBytes = Buffer.from(dist(file)).subarray(0, 1024);
      expect(firstBytes.toString("latin1"), file).toMatch(/<meta charset=/i);
    }
  });

  test("an unknown path gets a 404 status and the not-found page", async ({
    page,
    request,
  }) => {
    const res = await page.goto("/works/does-not-exist");
    expect(res?.status()).toBe(404);
    await expect(heading(page, NOT_FOUND)).toBeVisible();
    await expect(page).toHaveTitle(/^Not found — /);
    // A request for a chunk from an old build must get a 404, not an HTML page that would be cached as a script for a year.
    expect((await request.get("/assets/gone-abc123.js")).status()).toBe(404);
  });
});
