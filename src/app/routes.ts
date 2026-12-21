import { index, type RouteConfig, route } from "@react-router/dev/routes";
import { catalog } from "../content/catalog.ts";
import { pages, workPath } from "../data/site.ts";

// The fixed pages are keyed by their path in site.ts, so a page listed there without a module here, or the reverse, is a type error.
const fixed = {
  "/": "../pages/home/Home.tsx",
  "/why": "../pages/why/Why.tsx",
  "/credits": "../pages/credits/Credits.tsx",
} satisfies Record<(typeof pages)[number]["path"], string>;

export default [
  ...pages.map(({ path }) =>
    path === "/" ? index(fixed[path]) : route(path, fixed[path]),
  ),
  // One route per work, not one route with a :slug parameter, so that any other path matches the not-found route.
  // The host answers such a path with 404.html, which is prerendered from that route; matching a different route would replace the page on hydration.
  ...Object.values(catalog.works).map(({ slug }) =>
    route(workPath(slug), "../pages/work/WorkPage.tsx", { id: `work-${slug}` }),
  ),
  route("*", "../pages/NotFound.tsx"),
] satisfies RouteConfig;
