/** The files around the pages: the manifest, the sitemap, robots.txt and the host's response headers. */
import { origin, siteTitle } from "./address.ts";
import type { Page } from "./pages.ts";
import { tagline } from "./shelf.ts";

export const manifest = (background: string) =>
  JSON.stringify(
    {
      id: "/",
      name: siteTitle,
      short_name: "Collection",
      description: tagline,
      start_url: "/",
      display: "standalone",
      theme_color: background,
      background_color: background,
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

export const sitemap = (pages: readonly Page[]) => {
  const lines = pages.flatMap(({ path, real }) =>
    real
      ? [`  <url><loc>${origin}${path === "/" ? "" : path}</loc></url>`]
      : [],
  );
  return `<?xml version="1.0" encoding="UTF-8" ?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${lines.join("\n")}\n</urlset>\n`;
};

export const robots = `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;

/**
 * All three Cross-Origin-* headers are set, not just one: the site loads nothing from elsewhere, so they cost nothing, and a cross-origin resource added later fails to load instead of shipping unnoticed.
 * Referrer-Policy is not "no-referrer": with that, the Navigation API hides from a page where the visitor was before it was loaded.
 * The rest of the Content-Security-Policy is in each page (document.ts); frame-ancestors has no effect there.
 */
export const headers = `/*
  Content-Security-Policy: frame-ancestors 'self'
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: same-origin
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
  Cross-Origin-Resource-Policy: same-origin
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Permissions-Policy: camera=(), microphone=(), geolocation=(), browsing-topics=()

/assets/*
  Cache-Control: public, max-age=31536000, immutable
`;
