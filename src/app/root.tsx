import "@/styles/index.css";
import textFontUrl from "@fontsource/ubuntu/files/ubuntu-latin-400-normal.woff2?url";
import { type ReactNode, useEffect } from "react";
import {
  Links,
  type LinksFunction,
  Meta,
  Scripts,
  ScrollRestoration,
} from "react-router";
import { origin, siteTitle } from "@/data/site.ts";
import { initTheme } from "@/lib/theme.ts";
import { MoonSky } from "@/scene/MoonSky.tsx";
import { BackToTop } from "@/ui/BackToTop.tsx";
import { MessagePage } from "@/ui/MessagePage.tsx";
import { ThemeToggle } from "@/ui/ThemeToggle.tsx";
import { PageTransition } from "./PageTransition.tsx";

export const links: LinksFunction = () => [
  // A browser requests a stylesheet's fonts only once a layout needs them; body text needs this one on every page.
  {
    rel: "preload",
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
    href: textFontUrl,
  },
  { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
  { rel: "manifest", href: "/manifest.webmanifest" },
];

// Runs before first paint, so a stored choice of theme is never shown in the other theme first.
// Without a choice the page follows the system theme, in CSS alone.
// A choice makes its own theme-color meta apply whatever the system theme is.
// It changes their media attribute, not their content: React finds the metas by their content when it hydrates.
const THEME_SCRIPT = `try {
  const t = localStorage.getItem("theme");
  if (t === "light" || t === "dark") {
    document.documentElement.dataset.theme = t;
    for (const m of document.querySelectorAll('meta[name="theme-color"]'))
      m.media = m.dataset.theme === t ? "all" : "not all";
  }
} catch {}`;

export function Layout({ children }: { children: ReactNode }) {
  const { background } = __PALETTE__;
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="text-scale" content="scale" />
        <meta name="description" content={__SITE_DESCRIPTION__} />
        <meta property="og:title" content={siteTitle} />
        <meta property="og:description" content={__SITE_DESCRIPTION__} />
        <meta property="og:type" content="website" />
        <meta property="og:image" content={`${origin}/og.png`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="color-scheme" content="light dark" />
        {(["light", "dark"] as const).map((theme) => (
          <meta
            key={theme}
            name="theme-color"
            media={`(prefers-color-scheme: ${theme})`}
            content={background[theme]}
            data-theme={theme}
          />
        ))}
        <Meta />
        <Links />
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body style={__SPRINGS__}>
        {children}
        <ScrollRestoration storageKey={SCROLL_STORAGE_KEY} />
        <Scripts />
      </body>
    </html>
  );
}

const SCROLL_STORAGE_KEY = "scroll-positions";

/**
 * WebKit restores its own position for a reloaded or revisited entry after ScrollRestoration's script has scrolled, and the entry was "manual" while the page was open, so the position it restores is the top.
 * So once hydrated, a page left at the top that has a saved position is scrolled there again.
 */
function useWebKitScrollFix() {
  useEffect(() => {
    const [visit] = performance.getEntriesByType("navigation");
    if (
      !(visit instanceof PerformanceNavigationTiming) ||
      (visit.type !== "reload" && visit.type !== "back_forward") ||
      window.scrollY !== 0
    )
      return;
    try {
      const saved: Record<string, number> = JSON.parse(
        sessionStorage.getItem(SCROLL_STORAGE_KEY) ?? "{}",
      );
      const key = (window.history.state as { key?: string } | null)?.key;
      const y = key === undefined ? undefined : saved[key];
      if (typeof y === "number")
        window.scrollTo({ top: y, behavior: "instant" });
    } catch {
      /* storage may be unavailable */
    }
  }, []);
}

export default function App() {
  useEffect(() => initTheme(), []);
  useWebKitScrollFix();

  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      {/* CSS background shown before WebGL starts, and when there is none. */}
      <div aria-hidden="true" className="poster fixed inset-0 -z-20" />
      <MoonSky />
      <ThemeToggle />
      <BackToTop />
      <PageTransition />
    </>
  );
}

export function ErrorBoundary() {
  return (
    <MessagePage
      title="Clouds crossed the moon."
      message="Something failed while rendering this page."
    >
      {/* a plain link for a full page load, not a client-side navigation:
          the router is what just failed */}
      <a href="/" className="pill mt-10 text-body hover:text-accent">
        Return to the collection
      </a>
    </MessagePage>
  );
}
