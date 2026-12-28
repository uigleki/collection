/**
 * What the ground is made of: for every work, every song, the opening and the end one small picture without any detail left, all of them on one sheet.
 *
 * Each is brought to the same lightness here, so what is written on the page can be read on all of them, however the ground mixes them.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { covers } from "../content/covers.ts";
import {
  between,
  type Color,
  chroma,
  fromHex,
  hue,
  mix,
  polar,
  toRgb,
} from "./color.ts";
import { leading, type Patch, patches, SIDE } from "./palette.ts";
import { colorsOf, tracks, works } from "./shelf.ts";

/** Pictures in a row of the sheet. */
export const COLUMNS = 8;
const SHELF = join(import.meta.dirname, "../assets/works");

type Light = Color[];

interface Tone {
  /** How light it is, and how far it goes from there. */
  middle: number;
  spread: number;
  /** How much color it has. */
  color: number;
}

const paint = (at: (x: number, y: number) => Color): Light =>
  Array.from({ length: SIDE * SIDE }, (_, i) =>
    at(((i % SIDE) + 0.5) / SIDE, (Math.floor(i / SIDE) + 0.5) / SIDE),
  );

const clamp = (v: number, low: number, high: number) =>
  Math.max(low, Math.min(high, v));

/** Where there is only one color, lighter and darker of it has to do, with a little of the hues beside it. */
function single(color: Color): Patch[] {
  const [h, c] = [hue(color), chroma(color)];
  const spots = [
    { x: 0.2, y: 0.12, l: 0.78, turn: 0 },
    { x: 0.88, y: 0.34, l: 0.6, turn: 0.22 },
    { x: 0.16, y: 0.76, l: 0.52, turn: -0.22 },
    { x: 0.82, y: 0.94, l: 0.4, turn: 0.08 },
  ];
  const near = (x: number, y: number) => {
    const all = spots.map(
      (s) => 1 / ((s.x - x) ** 2 + (s.y - y) ** 2 + 0.03) ** 1.5,
    );
    const sum = all.reduce((p, q) => p + q);
    return all.map((v) => v / sum);
  };
  return spots.map(({ l, turn }, n) => ({
    color: polar(l, c, h + turn),
    share: 1 / spots.length,
    places: Float32Array.from(
      { length: SIDE * SIDE },
      (_, i) =>
        near(((i % SIDE) + 0.5) / SIDE, (Math.floor(i / SIDE) + 0.5) / SIDE)[
          n
        ] ?? 0,
    ),
  }));
}

/** A yellow that is made dark looks green. To the eye its dark form is amber. */
function amber(h: number, l: number) {
  const [from, to] = [1.35, 2.15];
  if (h < from || h > to) return h;
  const dark = clamp((0.72 - l) / 0.3, 0, 1);
  return h - (h - 1.18) * 0.85 * dark * Math.min(1, (to - h) / 0.5);
}

/** A cover's light. Covers differ far more in lightness and in color than grounds may, so both are brought to one measure. An `exact` light keeps its hue even where that looks green in the dark. */
function toned(
  of: readonly Patch[],
  tone: Tone,
  exact: boolean,
  accent?: Color,
): Light {
  const mean = (f: (c: Color) => number) =>
    of.reduce((p, { color, share }) => p + f(color) * share, 0) /
    of.reduce((p, { share }) => p + share, 0);
  const middle = mean(([l]) => l);
  const spread = Math.sqrt(mean(([l]) => (l - middle) ** 2));
  const contrast = Math.min(1.1, tone.spread / Math.max(0.01, spread));
  const depth = Math.min(2, tone.color / Math.max(0.01, mean(chroma)));
  const hues = leading(of);
  // A cover in black and white borrows a little of its work's own color.
  const lack = clamp(1 - (mean(chroma) * depth) / tone.color, 0, 1);
  const turned = exact ? (h: number) => h : amber;
  const own = of.map(({ color }): Color => {
    const l =
      tone.middle +
      clamp(
        (color[0] - middle) * contrast,
        -2.1 * tone.spread,
        2.1 * tone.spread,
      );
    const h = hue(color);
    // What belongs to neither of the leading hues steps back.
    const off = Math.min(1, ...hues.map((one) => Math.abs(between(one, h))));
    const c = Math.min(
      2 * tone.color,
      chroma(color) * depth * (1 - 0.75 * clamp((off - 0.45) / 0.55, 0, 1)),
    );
    // What has no color of its own, like clouds, takes a little of the leading one: grey beside a color looks dirty.
    const least = 0.4 * tone.color;
    const plain =
      c < least && hues[0] !== undefined
        ? polar(l, least, turned(hues[0], l))
        : polar(l, c, turned(h, l));
    if (!accent || lack < 0.15) return plain;
    const lent = tone.color * lack * (l < tone.middle ? 0.45 : 0.3);
    const with_ = polar(l, lent, turned(hue(accent), l));
    return [l, plain[1] + with_[1], plain[2] + with_[2]];
  });
  return paint((x, y) => {
    const i = Math.floor(y * SIDE) * SIDE + Math.floor(x * SIDE);
    return mix(
      own.map((color, n) => [color, (of[n]?.places[i] ?? 0) ** 1.4 + 1e-6]),
    );
  });
}

/** All the works at once, each where its cover is in the overview: the cool ones as the blue of an evening, the warm ones as its rose. */
function together(all: readonly Patch[][], tone: Tone): Light {
  const [across, down] = [5, 3];
  const [ROSE, BLUE] = [0.35, 4.65];
  const colors = all.map((of) =>
    mix(of.map(({ color, share }) => [color, share])),
  );
  const field = paint((x, y) =>
    mix(
      colors.map((color, n) => {
        const dx = x - ((n % across) + 0.5) / across;
        const dy = y - (Math.floor(n / across) + 0.5) / down;
        return [
          color,
          Math.exp(-(dx * dx * 40 + dy * dy * 24)) * (0.02 + chroma(color)),
        ];
      }),
    ),
  );
  const middle = mix(field.map((c) => [c, 1]));
  const most = (f: (c: Color) => number) => Math.max(...field.map(f));
  const lightest = most(([l]) => Math.abs(l - middle[0]));
  const warmest = most(([, a, b]) => Math.abs(a + b - middle[1] - middle[2]));
  return field.map(([l, a, b]) => {
    const warm = (a + b - middle[1] - middle[2]) / warmest - 0.25;
    return polar(
      tone.middle + ((l - middle[0]) / lightest) * tone.spread * 1.6,
      Math.abs(warm) * tone.color * 1.6,
      warm > 0 ? ROSE : BLUE,
    );
  });
}

/** The hour before the sun: hardly a color, and lighter towards the ground. */
const hour = (dark: boolean) =>
  paint((x, y) => {
    const low = y ** 1.6;
    return dark
      ? [
          0.17 + 0.09 * low,
          0.004 + 0.012 * low,
          -0.032 - 0.018 * low + 0.01 * x,
        ]
      : [0.9 + 0.045 * low, -0.004 + 0.018 * low, -0.022 + 0.034 * low];
  });

/** In this order they lie on the sheet. */
export const keys = [
  ...works.map(({ work }) => work.slug),
  "all",
  "end",
  ...tracks.map((_, n) => `song-${n + 1}`),
];

const tone = (middle: number, spread: number, color: number): Tone => ({
  middle,
  spread,
  color,
});
const TONES = {
  light: {
    work: tone(0.85, 0.042, 0.06),
    all: tone(0.94, 0.012, 0.02),
    song: tone(0.92, 0.02, 0.042),
  },
  dark: {
    work: tone(0.32, 0.05, 0.058),
    all: tone(0.23, 0.022, 0.022),
    song: tone(0.29, 0.04, 0.052),
  },
};

/** The sheet for each theme, as WebP. */
export async function sheets(): Promise<{ light: Buffer; dark: Buffer }> {
  const files = readdirSync(SHELF);
  const covered = new Set<string>(covers.map(({ slug }) => slug));
  const shelf = await Promise.all(
    works.map(async ({ work }) => {
      const accent = fromHex(work.accent);
      const small = files
        .filter((f) => covered.has(work.slug) && f.startsWith(`${work.slug}-`))
        .sort()[0];
      const of = small ? await patches(join(SHELF, small)) : single(accent);
      return { of, accent };
    }),
  );
  const draw = (theme: "light" | "dark") => {
    const { work, all, song } = TONES[theme];
    return sheet([
      ...shelf.map(({ of, accent }) => toned(of, work, false, accent)),
      together(
        shelf.map(({ of }) => of),
        all,
      ),
      hour(theme === "dark"),
      ...tracks.map((track) =>
        // Without a color of its own a song gets a grey light.
        toned(
          single(fromHex(colorsOf(track)?.[theme] ?? "#808080")),
          song,
          true,
        ),
      ),
    ]);
  };
  const [light, dark] = await Promise.all([draw("light"), draw("dark")]);
  return { light, dark };
}

function sheet(all: readonly Light[]) {
  const rows = Math.ceil(all.length / COLUMNS);
  const width = COLUMNS * SIDE;
  const pixels = new Uint8Array(width * rows * SIDE * 3);
  for (const [n, light] of all.entries())
    for (const [i, color] of light.entries()) {
      const x = (n % COLUMNS) * SIDE + (i % SIDE);
      const y = Math.floor(n / COLUMNS) * SIDE + Math.floor(i / SIDE);
      pixels.set(toRgb(color), (y * width + x) * 3);
    }
  return sharp(pixels, { raw: { width, height: rows * SIDE, channels: 3 } })
    .webp({ nearLossless: true, quality: 80, effort: 6 })
    .toBuffer();
}
