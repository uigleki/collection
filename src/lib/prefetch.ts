import { useContext, useEffect } from "react";
import { UNSAFE_FrameworkContext } from "react-router";

/**
 * Puts the code of every page in the browser's cache once the first page is hydrated, so a page change does not wait on the network.
 * It is little code: every work page shares one module.
 * Nothing is fetched when the browser reports Save-Data.
 *
 * React Router's own `<Link prefetch>` is not used: it imports the module, and reloads the page when that import fails, so losing the network would reload a page the reader is only scrolling, or cancel a navigation that has just started.
 */
export function usePrefetchPages() {
  const manifest = useContext(UNSAFE_FrameworkContext)?.manifest;
  useEffect(() => {
    const { connection } = navigator as {
      connection?: { saveData?: boolean };
    };
    if (!manifest || connection?.saveData) return;
    const files = new Set(
      Object.values(manifest.routes).flatMap((route) =>
        route ? [route.module, ...(route.imports ?? [])] : [],
      ),
    );
    for (const file of files) {
      // The first page's own modules are listed in its head.
      if (document.querySelector(`link[rel="modulepreload"][href="${file}"]`))
        continue;
      fetch(file, { priority: "low" })
        .then((response) => response.arrayBuffer())
        .catch(() => {});
    }
  }, [manifest]);
}
