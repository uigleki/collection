import { defineConfig } from "vitest/config";
import { site } from "./src/site/plugin.ts";

export default defineConfig({
  plugins: [site()],
  server: {
    watch: {
      // .direnv symlinks the flake's inputs (all of nixpkgs) into the tree, and the watcher follows symlinks: crawling them delays the dev server's start.
      ignored: ["**/.direnv/**", "**/dist/**", "**/playwright-report/**"],
    },
  },
  test: {
    include: ["{scripts,src}/**/*.test.ts"],
  },
});
