/**
 * The moon at the end of the home page, drawn from what lies where on its near side: north is up, as from the northern half of the earth.
 *
 * The picture holds only the dark of it, as transparency. How light it is and what color its seas have is the style sheet's to say, so one picture serves both themes.
 *
 * Run after changing it: pnpm node scripts/moon.ts
 */
import { resolve } from "node:path";
import sharp from "sharp";

const OUT = resolve(import.meta.dirname, "../src/assets/moon.webp");
const SIDE = 512;

type Spot = [x: number, y: number, width: number, height: number];
/** The seas, on a disc from -1 to 1. */
const SEAS: Spot[] = [
  [-0.3, -0.5, 0.31, 0.27], // Imbrium
  [0.27, -0.43, 0.19, 0.18], // Serenitatis
  [0.5, -0.13, 0.23, 0.19], // Tranquillitatis
  [0.83, -0.29, 0.07, 0.11], // Crisium
  [0.78, 0.1, 0.11, 0.19], // Fecunditatis
  [0.55, 0.27, 0.1, 0.1], // Nectaris
  [-0.72, -0.24, 0.2, 0.36], // Procellarum
  [-0.5, -0.02, 0.24, 0.17], // Insularum
  [-0.62, 0.4, 0.1, 0.11], // Humorum
  [-0.27, 0.36, 0.2, 0.15], // Nubium
  [-0.36, 0.17, 0.14, 0.1], // Cognitum
  [0.06, -0.22, 0.09, 0.08], // Vaporum
  [0.02, -0.83, 0.42, 0.04], // Frigoris
];
/** Young craters, whose dust is bright: where, how large, how far their rays go. */
const CRATERS: [x: number, y: number, size: number, rays: number][] = [
  [-0.14, 0.69, 0.034, 0.75], // Tycho
  [-0.33, -0.17, 0.032, 0.2], // Copernicus
  [-0.61, -0.14, 0.017, 0.14], // Kepler
  [-0.67, -0.4, 0.018, 0.09], // Aristarchus
  [0.86, 0.17, 0.014, 0.12], // Langrenus
  [0.47, -0.62, 0.014, 0.1], // Proclus' neighbor
];

/** The same for the same place, and between -1 and 1. */
function noise(x: number, y: number) {
  const at = (i: number, j: number) => {
    const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return (v - Math.floor(v)) * 2 - 1;
  };
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const soft = (t: number) => t * t * (3 - 2 * t);
  const [u, v] = [soft(x - i), soft(y - j)];
  const across = (row: number) => at(i, row) * (1 - u) + at(i + 1, row) * u;
  return across(j) * (1 - v) + across(j + 1) * v;
}
/** Large and small at once, as ground is. */
function rough(x: number, y: number, octaves: number) {
  let [sum, size, step] = [0, 0.5, 1];
  for (let n = 0; n < octaves; n++) {
    sum += noise(x * step + n * 17.3, y * step - n * 9.1) * size;
    size *= 0.55;
    step *= 2.07;
  }
  return sum;
}
const smooth = (low: number, high: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

/** Old craters by the hundred, most of them in the south. */
const PITS = Array.from({ length: 170 }, (_, n): Spot => {
  const at = (k: number) => (noise(n * 7, k * 13) + 1) / 2;
  const r = Math.sqrt(at(1)) * 0.96;
  const way = at(2) * 2 * Math.PI;
  const size = 0.012 + 0.035 * at(3) ** 3;
  return [r * Math.cos(way), r * Math.sin(way) * 0.86 + 0.13, size, size];
});

/** How dark the moon is at a place, 0 to 1. */
function dark(x: number, y: number) {
  const r = Math.hypot(x, y);
  // Seen from the side towards the edge, everything gets narrower.
  const depth = Math.sqrt(Math.max(0, 1 - Math.min(1, r) ** 2));
  const [u, v] = [x / (0.55 + 0.45 * depth), y / (0.55 + 0.45 * depth)];
  const wx = x + 0.1 * rough(u * 3.1 + 3, v * 3.1, 6);
  const wy = y + 0.1 * rough(u * 3.1, v * 3.1 + 8, 6);
  let sea = 0;
  for (const [cx, cy, w, h] of SEAS) {
    const d = ((wx - cx) / w) ** 2 + ((wy - cy) / h) ** 2;
    sea = 1 - (1 - sea) * (1 - Math.exp(-(d ** 1.6) * 0.75));
  }
  const shore = smooth(0.36, 0.6, sea + 0.16 * rough(u * 7 + 60, v * 7, 5));
  let light = 0;
  let pit = 0;
  for (const [cx, cy, size, rays] of CRATERS) {
    const [dx, dy] = [x - cx, y - cy];
    const d = Math.hypot(dx, dy);
    const way = Math.atan2(dy, dx);
    const beam =
      0.35 +
      smooth(-0.1, 0.8, noise(way * 2.3 + 40, cx * 90)) +
      0.5 * smooth(0, 0.8, noise(way * 5.3 + 90, cy * 90));
    light +=
      0.42 * beam * Math.exp(-d / (rays * 0.42)) * smooth(size, size * 2.5, d);
    light += 0.9 * Math.exp(-((d / (size * 1.5)) ** 2));
    pit += 0.4 * Math.exp(-(((d - size * 0.2) / (size * 0.45)) ** 2));
  }
  for (const [cx, cy, size] of PITS) {
    const d = Math.hypot(x - cx, y - cy) / size;
    if (d > 1.8) continue;
    pit += 0.5 * Math.exp(-((d / 0.8) ** 4)) * (0.6 + 0.4 * ((x - cx) / size));
    light += 0.3 * Math.exp(-(((d - 1.05) / 0.22) ** 2)) * (1 - shore);
  }
  const sheet = 0.72 + 0.5 * rough(u * 3.3 + 20, v * 3.3, 5);
  const land = 0.14 + 0.32 * rough(u * 7 + 5, v * 7, 6);
  const grain = 0.05 * rough(u * 40, v * 40, 2);
  const edge = 0.24 * (1 - depth) ** 2.2;
  return Math.max(
    0,
    Math.min(
      1,
      (land * (1 - shore) + sheet * shore + grain) *
        (1 - 0.62 * Math.min(1, light)) +
        pit * 0.25 +
        edge,
    ),
  );
}

const pixels = new Uint8Array(SIDE * SIDE * 4);
for (let j = 0; j < SIDE; j++)
  for (let i = 0; i < SIDE; i++) {
    const x = ((i + 0.5) / SIDE) * 2 - 1;
    const y = ((j + 0.5) / SIDE) * 2 - 1;
    pixels[(j * SIDE + i) * 4 + 3] = Math.round(255 * dark(x, y));
  }
const { size } = await sharp(pixels, {
  raw: { width: SIDE, height: SIDE, channels: 4 },
})
  .webp({ quality: 1, alphaQuality: 50, effort: 6 })
  .toFile(OUT);
console.log(`wrote ${OUT}, ${(size / 1024).toFixed(1)} KB`);
