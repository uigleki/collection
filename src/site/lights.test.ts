import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { COLUMNS, sheets } from "./lights.ts";
import { SIDE } from "./palette.ts";
import { themed } from "./site.ts";

const css = readFileSync(join(import.meta.dirname, "../styles/base.css"));
/** The quietest color anything is written in. */
const quiet = themed(String(css), "--quiet");
const { keys, ...sheet } = await sheets();

/** WCAG's relative luminance, of bytes. */
const luminance = (rgb: readonly number[]) => {
  const [r = 0, g = 0, b = 0] = rgb.map((byte) => {
    const v = byte / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (p: number, q: number) =>
  (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05);

describe.each(["light", "dark"] as const)("the %s lights", (theme) => {
  it("can be read on wherever the text stands", async () => {
    const ink = luminance([...Buffer.from(quiet[theme].slice(1), "hex")]);
    for (const [n, key] of keys.entries()) {
      const pixels = await sharp(sheet[theme])
        .extract({
          left: (n % COLUMNS) * SIDE,
          top: Math.floor(n / COLUMNS) * SIDE,
          width: SIDE,
          height: SIDE,
        })
        .removeAlpha()
        .raw()
        .toBuffer();
      let worst = 21;
      for (let i = 0; i < pixels.length; i += 3)
        worst = Math.min(
          worst,
          contrast(ink, luminance([...pixels.subarray(i, i + 3)])),
        );
      // WCAG AA.
      expect(worst, key).toBeGreaterThan(4.5);
    }
  });
});
