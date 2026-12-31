/**
 * The moon at the end of the home page, drawn from what lies where on its near side: north is up, as from the northern half of the earth.
 *
 * The picture holds only how much of it is lit, as opacity: where its seas are, the sky shows through, as it does by day. What color it has is the style sheet's to say, so one picture serves both themes.
 *
 * Run after changing it: pnpm node scripts/moon.ts
 */
import { resolve } from "node:path";
import sharp from "sharp";

const OUT = resolve(import.meta.dirname, "../src/assets/moon.webp");
const SIDE = 640;

/** The seas, on a disc from -1 to 1: where, how large, how dark, how far turned. */
const SEAS: [
  x: number,
  y: number,
  width: number,
  height: number,
  dark: number,
  turn?: number,
][] = [
  [-0.27, -0.52, 0.3, 0.27, 0.8], // Imbrium
  [0.28, -0.46, 0.19, 0.17, 0.85], // Serenitatis
  [0.47, -0.15, 0.24, 0.19, 0.95, 0.25], // Tranquillitatis
  [0.82, -0.29, 0.075, 0.115, 0.9], // Crisium
  [0.76, 0.1, 0.11, 0.2, 0.72, -0.15], // Fecunditatis
  [0.53, 0.26, 0.1, 0.1, 0.72], // Nectaris
  [-0.7, -0.3, 0.2, 0.34, 0.72, 0.18], // Procellarum, north
  [-0.66, 0.02, 0.19, 0.22, 0.74], // Procellarum, south
  [-0.46, 0.03, 0.2, 0.15, 0.66], // Insularum
  [-0.6, 0.41, 0.095, 0.105, 0.82], // Humorum
  [-0.24, 0.36, 0.19, 0.14, 0.7, 0.3], // Nubium
  [-0.36, 0.2, 0.14, 0.1, 0.66], // Cognitum
  [0.05, -0.25, 0.09, 0.07, 0.5, 0.3], // Vaporum
  [0, -0.05, 0.09, 0.05, 0.3], // Sinus Medii
  [-0.02, -0.83, 0.44, 0.038, 0.5], // Frigoris, west
  [0.44, -0.8, 0.16, 0.035, 0.35], // Frigoris, east
  [-0.42, 0.52, 0.04, 0.05, 0.2], // Palus Epidemiarum
  [0.62, -0.52, 0.08, 0.04, 0.15], // Lacus Somniorum
];
/** Young craters, whose dust is bright: where, how large, how far their rays go, how bright. */
const CRATERS: [
  x: number,
  y: number,
  size: number,
  rays: number,
  bright: number,
][] = [
  [-0.14, 0.69, 0.03, 0.95, 0.55], // Tycho
  [-0.33, -0.17, 0.03, 0.26, 0.5], // Copernicus
  [-0.61, -0.14, 0.016, 0.17, 0.42], // Kepler
  [-0.67, -0.4, 0.015, 0.1, 0.6], // Aristarchus
  [0.86, 0.17, 0.014, 0.14, 0.3], // Langrenus
  [0.7, -0.33, 0.012, 0.14, 0.35], // Proclus
  [0.35, 0.42, 0.012, 0.15, 0.2],
];

/** The same for the same place, and between -1 and 1. */
function noise(x: number, y: number) {
  const at = (i: number, j: number) => {
    const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return (v - Math.floor(v)) * 2 - 1;
  };
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const soft = (t: number) => t ** 3 * (t * (t * 6 - 15) + 10);
  const [u, v] = [soft(x - i), soft(y - j)];
  const across = (row: number) => at(i, row) * (1 - u) + at(i + 1, row) * u;
  return across(j) * (1 - v) + across(j + 1) * v;
}
const [COS, SIN] = [Math.cos(0.6), Math.sin(0.6)];
/** Large and small at once, as ground is. Each size is turned, so no grid shows. */
function rough(x: number, y: number, octaves: number) {
  let [sum, size, step] = [0, 0.5, 1];
  let [u, v] = [x, y];
  for (let n = 0; n < octaves; n++) {
    sum += noise(u * step + n * 17.3, v * step - n * 9.1) * size;
    size *= 0.55;
    step *= 2.03;
    [u, v] = [COS * u - SIN * v, SIN * u + COS * v];
  }
  return sum;
}
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (low: number, high: number, v: number) => {
  const t = clamp((v - low) / (high - low));
  return t * t * (3 - 2 * t);
};

/** Old craters by the hundred, most of them in the south, narrower towards the edge. */
const PITS = Array.from({ length: 420 }, (_, n) => {
  const at = (k: number) => (noise(n * 7, k * 13) + 1) / 2;
  const r = Math.sqrt(at(1)) * 0.97;
  const way = at(2) * 2 * Math.PI;
  const [x, y] = [r * Math.cos(way), r * Math.sin(way) * 0.8 + 0.18];
  const turn = Math.atan2(y, x);
  return {
    x,
    y,
    size: 0.007 + 0.03 * at(3) ** 3.5,
    narrow: Math.sqrt(Math.max(0.08, 1 - x * x - y * y)),
    cos: Math.cos(turn),
    sin: Math.sin(turn),
  };
}).filter(({ x, y }) => x * x + y * y < 0.95);

/** How dark the moon is at a place, 0 to 1. */
function dark(x: number, y: number) {
  const r = Math.hypot(x, y);
  // Seen from the side towards the edge, everything gets narrower.
  const depth = Math.sqrt(Math.max(0, 1 - Math.min(1, r) ** 2));
  const [u, v] = [x / (0.55 + 0.45 * depth), y / (0.55 + 0.45 * depth)];
  const wx = x + 0.15 * rough(u * 2.6 + 3, v * 2.6, 7);
  const wy = y + 0.15 * rough(u * 2.6, v * 2.6 + 8, 7);
  let sea = 0;
  for (const [cx, cy, w, h, deep, turn = 0] of SEAS) {
    const [dx, dy] = [wx - cx, wy - cy];
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const d = ((c * dx + s * dy) / w) ** 2 + ((c * dy - s * dx) / h) ** 2;
    // Where two of them meet, they run into each other.
    sea = 1 - (1 - sea) * (1 - (1 - smooth(0.35, 1.75, d)) * deep);
  }
  sea *= 0.86 + 0.42 * rough(u * 3.3 + 20, v * 3.3, 6);
  sea += 0.1 * rough(u * 9 + 60, v * 9, 5) * smooth(0, 0.4, sea);

  let light = 0;
  let pit = 0;
  for (const [cx, cy, size, rays, bright] of CRATERS) {
    const d = Math.hypot(x - cx, y - cy);
    const beam =
      0.7 +
      0.5 * smooth(-0.05, 0.7, rough(x * 4 + cx * 30, y * 4 + cy * 30, 4));
    light +=
      bright *
      (beam * Math.exp(-d / (rays * 0.4)) * smooth(size, size * 2.2, d) +
        0.55 * Math.exp(-((d / (size * 1.7)) ** 2)));
  }
  // On the dark ground of a sea they hardly show.
  const shown = 1 - 0.8 * clamp(sea * 1.3);
  for (const { x: cx, y: cy, size, narrow, cos, sin } of PITS) {
    const [dx, dy] = [x - cx, y - cy];
    if (Math.abs(dx) > 2 * size || Math.abs(dy) > 2 * size) continue;
    const d =
      Math.hypot((dx * cos + dy * sin) / narrow, dy * cos - dx * sin) / size;
    pit += 0.06 * Math.exp(-((d / 0.75) ** 4)) * shown;
    light += 0.12 * Math.exp(-(((d - 1.02) / 0.3) ** 2)) * shown;
  }

  const land = Math.max(0, 0.1 + 0.17 * rough(u * 5 + 5, v * 5, 7));
  const ground = clamp(land * (1 - clamp(sea)) + sea * 0.92);
  const grain = 0.03 * rough(u * 38, v * 38, 3) * (1 - 0.4 * sea);
  const edge = 0.2 * (1 - depth) ** 3;
  return clamp(
    ground * (1 - 0.6 * clamp(light)) +
      pit -
      0.05 * clamp(light) +
      grain +
      edge,
  );
}

const pixels = new Uint8Array(SIDE * SIDE * 4);
for (let j = 0; j < SIDE; j++)
  for (let i = 0; i < SIDE; i++) {
    const x = ((i + 0.5) / SIDE) * 2 - 1;
    const y = ((j + 0.5) / SIDE) * 2 - 1;
    pixels[(j * SIDE + i) * 4 + 3] = Math.round(255 * (1 - 0.95 * dark(x, y)));
  }
const { size } = await sharp(pixels, {
  raw: { width: SIDE, height: SIDE, channels: 4 },
})
  .webp({ quality: 1, alphaQuality: 70, effort: 6 })
  .toFile(OUT);
console.log(`wrote ${OUT}, ${(size / 1024).toFixed(1)} KB`);
