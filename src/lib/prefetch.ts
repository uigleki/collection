import { useEffect } from "react";

// Empty in the server build, which already holds every page.
const pages = import.meta.env.SSR
  ? []
  : [
      () => import("@/pages/home/Home.tsx"),
      () => import("@/pages/work/WorkPage.tsx"),
      () => import("@/pages/why/Why.tsx"),
      () => import("@/pages/credits/Credits.tsx"),
    ];

/**
 * Loads the code of every page once the first page is hydrated, so a page change does not wait on the network.
 * It is little code: every work page shares one module.
 * Nothing is loaded when the browser reports Save-Data.
 *
 * React Router's `<Link prefetch>` is not used: when its import fails it reloads the page, so losing the network would reload a page the reader is only scrolling, or cancel a navigation that has just started.
 */
export function usePrefetchPages() {
  useEffect(() => {
    const { connection } = navigator as {
      connection?: { saveData?: boolean };
    };
    if (connection?.saveData) return;
    for (const load of pages) load().catch(() => {});
  }, []);
}
