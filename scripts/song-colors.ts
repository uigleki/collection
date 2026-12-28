/**
 * Works out the two colors of every song from its seed, as Flutter's ColorScheme.fromSeed does: the `primary` of the light scheme and of the dark one, with the tonal spot variant and the default contrast.
 * A seed is the color a song's cover art is known by. A song whose cover has no color has none here, and is null.
 *
 * Run after adding a song or changing a seed: pnpm node scripts/song-colors.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { build, type Rolldown } from "vite";
import type { SongColors } from "../src/content/types.ts";

const FILE = resolve(import.meta.dirname, "../src/content/song-colors.json");

// The package leaves out the file extensions that Node needs, so it has to be bundled before it can be loaded.
const { output } = (await build({
  configFile: false,
  logLevel: "error",
  root: resolve(import.meta.dirname, ".."),
  build: {
    write: false,
    lib: {
      entry: "node_modules/@material/material-color-utilities/index.js",
      formats: ["es"],
    },
  },
}).then((all) =>
  Array.isArray(all) ? all[0] : all,
)) as Rolldown.RolldownOutput;
const { Hct, SchemeTonalSpot, argbFromHex, hexFromArgb } = (await import(
  `data:text/javascript;base64,${Buffer.from(output[0].code).toString("base64")}`
)) as typeof import("@material/material-color-utilities");

const primary = (seed: string, dark: boolean) =>
  hexFromArgb(
    new SchemeTonalSpot(Hct.fromInt(argbFromHex(seed)), dark, 0).primary,
  );

const songs: SongColors = JSON.parse(readFileSync(FILE, "utf8"));
const done = Object.entries(songs).map(([name, colors]) => {
  if (!colors) return [name, null];
  const { seed } = colors;
  return [
    name,
    { seed, light: primary(seed, false), dark: primary(seed, true) },
  ];
});
writeFileSync(FILE, `${JSON.stringify(Object.fromEntries(done), null, 2)}\n`);
console.log(`wrote the colors of ${done.length} songs`);
