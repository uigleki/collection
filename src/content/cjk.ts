/** What the Chinese and Japanese fonts have to draw, and how they are cut down to it. */

/** CJK, kana and full-width characters, as code points in hex. */
const RANGES = [
  ["3000", "30ff"],
  ["3400", "4dbf"],
  ["4e00", "9fff"],
  ["f900", "faff"],
  ["ff00", "ffef"],
];
const CJK = new RegExp(
  `[${RANGES.map(([from, to]) => `\\u${from}-\\u${to}`).join("")}]`,
);
export const isCjk = (character: string) => CJK.test(character);
/** The same for a font face in a style sheet. */
export const CJK_RANGE = `unicode-range:${RANGES.map(([from, to]) => `U+${from}-${to}`.toUpperCase()).join()}`;

/** `text-spacing-trim` needs halt; kern is on by default. Each one kept adds its alternate glyphs to the files, so a feature the style sheets start using has to be added here. */
export const CJK_FEATURES = ["halt", "kern", "palt"];
