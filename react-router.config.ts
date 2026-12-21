import { join } from "node:path";
import type { Config } from "@react-router/dev/config";
import { everyPage, finishPages, NOT_FOUND_PATH } from "./src/build/pages.ts";

export default {
  appDirectory: "src/app",
  buildDirectory: "dist",
  // Every page is prerendered to a file, so it is readable before its script runs and where scripts never run.
  ssr: false,
  prerender: () => [...everyPage().map(({ path }) => path), NOT_FOUND_PATH],
  buildEnd: ({ reactRouterConfig }) =>
    finishPages(join(reactRouterConfig.buildDirectory, "client")),
} satisfies Config;
