/**
 * What the ground is made of: for every work, every song, the opening and the end one small picture without any detail left, all of them on one sheet. Runs at build time only.
 *
 * Each is brought to the same lightness here, so what is written on the page can be read on all of them, however they are mixed.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { entries, placeholders } from "../../lab/pages.ts";
import { name, tracks } from "./page.ts";
import colors from "./songs.json" with { type: "json" };

const SIDE = 32;
export const COLUMNS = 8;
const SHELF = join(import.meta.dirname, "../../src/assets/works");

type Color = [l: number, a: number, b: number];
const linear = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const gamma = (v: number) =>
  v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
/** To OKLab, where mixing and turning a hue looks like it. */
function lab(r: number, g: number, b: number): Color {
  const [x, y, z] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z);
  const m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z);
  const s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
function rgb([L, a, b]: Color) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) => Math.round(gamma(Math.max(0, Math.min(1, v))) * 255));
}
const hex = (color: string): Color => {
  const n = Number.parseInt(color.slice(1), 16);
  return lab((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
type Tile = Color[];
const tile = (at: (x: number, y: number) => Color): Tile =>
  Array.from({ length: SIDE * SIDE }, (_, i) =>
    at(((i % SIDE) + 0.5) / SIDE, (Math.floor(i / SIDE) + 0.5) / SIDE),
  );

/** One color alone has nothing in it that could flow. So its neighbors on the color wheel join it, some lighter and some darker. */
function around([, a, b]: Color, turn = 0.75): Tile {
  const hue = Math.atan2(b, a);
  const chroma = Math.hypot(a, b);
  const spot = (x: number, y: number, dh: number, l: number) => ({
    x,
    y,
    color: [
      l,
      chroma * Math.cos(hue + dh),
      chroma * Math.sin(hue + dh),
    ] as Color,
  });
  const spots = [
    spot(0.2, 0.15, 0, 0.74),
    spot(0.85, 0.3, turn, 0.62),
    spot(0.25, 0.8, -turn, 0.55),
    spot(0.8, 0.9, turn * 0.4, 0.44),
  ];
  return tile((x, y) => {
    const near = spots.map(
      (s) => 1 / ((s.x - x) ** 2 + (s.y - y) ** 2 + 0.03) ** 1.5,
    );
    const sum = near.reduce((p, q) => p + q);
    return [0, 1, 2].map((k) =>
      spots.reduce(
        (p, { color }, n) => p + ((near[n] ?? 0) / sum) * (color[k] ?? 0),
        0,
      ),
    ) as Color;
  });
}
async function picture(file: string, side = SIDE, soft = 2.3): Promise<Tile> {
  const { data } = await sharp(join(SHELF, file))
    .removeAlpha()
    .resize(side, side, { fit: "fill" })
    .blur(soft)
    .raw()
    .toBuffer({ resolveWithObject: true });
  return Array.from({ length: side * side }, (_, i) =>
    lab(
      (data[i * 3] ?? 0) / 255,
      (data[i * 3 + 1] ?? 0) / 255,
      (data[i * 3 + 2] ?? 0) / 255,
    ),
  );
}

interface Tone {
  /** How light it is, and how far it goes from there. */
  middle: number;
  spread: number;
  /** How much color it has. */
  chroma: number;
}
/** Covers differ far more in lightness and color than grounds may. */
function toned(of: Tile, tone: Tone, accent?: Color): Tile {
  const mean = (f: (c: Color) => number) =>
    of.reduce((p, c) => p + f(c), 0) / of.length;
  const middle = mean(([l]) => l);
  const spread = Math.sqrt(mean(([l]) => (l - middle) ** 2));
  const color = mean(([, a, b]) => Math.hypot(a, b));
  const contrast = Math.min(1.3, tone.spread / Math.max(0.01, spread));
  const depth = Math.min(1.7, tone.chroma / Math.max(0.004, color));
  // A black and white cover borrows its work's own color: deep where the cover is dark, hardly any where it is light.
  const lack = Math.max(0, 1 - (color * depth) / tone.chroma);
  const strength = accent
    ? (tone.chroma * lack * 0.75) /
      Math.max(0.03, Math.hypot(accent[1], accent[2]))
    : 0;
  return of.map(([l, a, b]) => {
    const at = (l - middle) * contrast;
    const lent = strength * Math.max(0.15, 1 - at / (2.2 * tone.spread));
    const off = Math.max(-2.1 * tone.spread, Math.min(2.1 * tone.spread, at));
    const [p, q] = [
      a * depth + (accent?.[1] ?? 0) * lent,
      b * depth + (accent?.[2] ?? 0) * lent,
    ];
    const much = Math.min(
      1,
      (2.4 * tone.chroma) / Math.max(1e-6, Math.hypot(p, q)),
    );
    return [tone.middle + off, p * much, q * much];
  });
}

/** Every work's colors in the places its cover has in the overview, run together. */
const together = (all: Tile[]): Tile => {
  const [across, down] = [5, 3];
  const colors = all.map(
    (one) =>
      [0, 1, 2].map(
        (k) => one.reduce((p, c) => p + (c[k] ?? 0), 0) / one.length,
      ) as Color,
  );
  return tile((x, y) => {
    let sum = 0;
    const out: Color = [0, 0, 0];
    for (const [n, color] of colors.entries()) {
      const dx = x - ((n % across) + 0.5) / across;
      const dy = y - (Math.floor(n / across) + 0.5) / down;
      // The more color a work has, the further it carries.
      const near =
        Math.exp(-(dx * dx * 48 + dy * dy * 30)) *
        (0.02 + Math.hypot(color[1], color[2]));
      sum += near;
      for (const k of [0, 1, 2] as const) out[k] += color[k] * near;
    }
    return out.map((v) => v / sum) as Color;
  });
};

const files = readdirSync(SHELF);
const works = await Promise.all(
  entries.map(async ({ work }) => {
    const small = files.filter((f) => f.startsWith(`${work.slug}-`)).sort()[0];
    return {
      key: work.slug,
      accent: hex(work.accent),
      raw:
        small && placeholders.has(work.slug)
          ? await picture(small)
          : around(hex(work.accent)),
    };
  }),
);
const all = together(works.map(({ raw }) => raw));
const songs = tracks.map((track, n) => {
  const color = (colors as Record<string, string>)[name(track)];
  if (!color)
    throw new Error(`art/m/songs.json has no color for ${name(track)}`);
  return { key: `song-${n + 1}`, raw: around(hex(color), 0.5) };
});
/** The hour before the sun: hardly a color, and lighter towards the ground. */
const hour = (dark: boolean) =>
  tile((x, y) => {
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
  ...works.map(({ key }) => key),
  "all",
  "end",
  ...songs.map(({ key }) => key),
];
export async function sheet(dark: boolean) {
  const tone = (middle: number, spread: number, chroma: number) => ({
    middle,
    spread,
    chroma,
  });
  const tiles = [
    ...works.map(({ raw, accent }) =>
      toned(
        raw,
        dark ? tone(0.33, 0.05, 0.062) : tone(0.85, 0.042, 0.066),
        accent,
      ),
    ),
    toned(all, dark ? tone(0.235, 0.026, 0.03) : tone(0.94, 0.016, 0.03)),
    hour(dark),
    ...songs.map(({ raw }) =>
      toned(raw, dark ? tone(0.29, 0.04, 0.05) : tone(0.89, 0.026, 0.046)),
    ),
  ];
  const rows = Math.ceil(tiles.length / COLUMNS);
  const width = COLUMNS * SIDE;
  const pixels = new Uint8Array(width * rows * SIDE * 3);
  for (const [n, one] of tiles.entries())
    for (const [i, color] of one.entries()) {
      const x = (n % COLUMNS) * SIDE + (i % SIDE);
      const y = Math.floor(n / COLUMNS) * SIDE + Math.floor(i / SIDE);
      pixels.set(rgb(color), (y * width + x) * 3);
    }
  return sharp(pixels, { raw: { width, height: rows * SIDE, channels: 3 } })
    .webp({ nearLossless: true, quality: 80, effort: 6 })
    .toBuffer();
}
