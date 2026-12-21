import { type RefObject, useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { origin, siteTitle } from "@/data/site.ts";

// The location key of the previous page.
// Lets the hook tell a route change (focus moves to the new h1, including on Back to the home page) from the first render of a visit or a StrictMode re-run (focus is not moved, so the first Tab reaches the skip link).
let lastKey: string | null = null;

/**
 * Moves focus to the page's h1 on a route change, so keyboard and screen-reader users start at the new content, not on the link they activated.
 */
export function usePage(): RefObject<HTMLHeadingElement | null> {
  const h1 = useRef<HTMLHeadingElement>(null);
  const { key } = useLocation();
  useEffect(() => {
    if (lastKey !== null && lastKey !== key) {
      h1.current?.focus({ preventScroll: true });
    }
    lastKey = key;
  }, [key]);
  return h1;
}

/**
 * The page's title and canonical URL, which React places in the document head.
 * The title is the page's `name` followed by the site's; the home page has no name of its own.
 * The canonical URL is always the site's own origin, not the current host: a preview deployment must not declare itself the canonical copy.
 */
export function PageHead({
  name,
  canonical = true,
}: {
  name?: string;
  canonical?: boolean;
}) {
  const { pathname } = useLocation();
  // React Router prerenders each page at its path with a trailing slash; the page is served without one.
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  return (
    <>
      <title>{name ? `${name} — ${siteTitle}` : siteTitle}</title>
      {canonical && <link rel="canonical" href={`${origin}${path}`} />}
    </>
  );
}
