/**
 * The few colors a cover is made of, and where on it they are.
 *
 * Blurring a cover makes colors that are not on it: where yellow meets blue it turns green. So its colors are found first, and only their places are blurred.
 */
import sharp from "sharp";
import { between, type Color, chroma, fromRgb, hue, mix } from "./color.ts";

/** The side of a light, in points. The shader that draws them (src/client/flow.ts) has the same number. */
export const SIDE = 32;

export interface Patch {
  color: Color;
  /** The part of the cover it takes up, 0 to 1. */
  share: number;
  /** How much of it there is at each point of the light. */
  places: Float32Array;
}

/** Squared: it is only compared. */
const distance = (p: Color, q: Color) =>
  ((p[0] - q[0]) * 0.6) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;

/** k-means, started from the points that are furthest from each other, so the same cover always gives the same colors. */
function cluster(points: readonly Color[], count: number) {
  const centers: Color[] = [mix(points.map((p) => [p, 1]))];
  while (centers.length < count) {
    let [best, far] = [points[0] as Color, -1];
    for (const p of points) {
      const d = Math.min(...centers.map((c) => distance(p, c)));
      if (d > far) [best, far] = [p, d];
    }
    centers.push(best);
  }
  let own: number[] = [];
  for (let round = 0; round < 24; round++) {
    own = points.map((p) => {
      let [nearest, least] = [0, Number.POSITIVE_INFINITY];
      for (let n = 0; n < centers.length; n++) {
        const d = distance(p, centers[n] as Color);
        if (d < least) [nearest, least] = [n, d];
      }
      return nearest;
    });
    for (const [n] of centers.entries()) {
      const mine = points.filter((_, i) => own[i] === n);
      if (mine.length > 0) centers[n] = mix(mine.map((p) => [p, 1]));
    }
  }
  return { centers, own };
}

export async function patches(file: string): Promise<Patch[]> {
  const side = SIDE * 2;
  const data = await sharp(file)
    .removeAlpha()
    .resize(side, side, { fit: "fill" })
    .raw()
    .toBuffer();
  const at = (i: number) => (data[i] ?? 0) / 255;
  const points = Array.from({ length: side * side }, (_, i) =>
    fromRgb(at(i * 3), at(i * 3 + 1), at(i * 3 + 2)),
  );
  const { centers, own } = cluster(points, 7);
  return centers.flatMap((color, n) => {
    const share = own.filter((o) => o === n).length / own.length;
    if (share < 0.015) return [];
    return [{ color, share, places: soft(own, side, n) }];
  });
}

/** Where one of the colors is, blurred, at each point of the light. */
function soft(own: readonly number[], side: number, n: number) {
  const SIGMA = 4.4;
  const REACH = 12;
  const kernel = Array.from({ length: REACH * 2 + 1 }, (_, i) =>
    Math.exp(-((i - REACH) ** 2) / (2 * SIGMA ** 2)),
  );
  const pass = (from: Float32Array, dx: number, dy: number) =>
    Float32Array.from(from, (_, i) => {
      const [x, y] = [i % side, Math.floor(i / side)];
      let [sum, weight] = [0, 0];
      for (let k = 0; k < kernel.length; k++) {
        const w = kernel[k] ?? 0;
        const px = x + (k - REACH) * dx;
        const py = y + (k - REACH) * dy;
        if (px < 0 || py < 0 || px >= side || py >= side) continue;
        sum += w * (from[py * side + px] ?? 0);
        weight += w;
      }
      return sum / weight;
    });
  const hard = Float32Array.from(own, (o) => (o === n ? 1 : 0));
  const wide = pass(pass(hard, 1, 0), 0, 1);
  return Float32Array.from({ length: SIDE * SIDE }, (_, i) => {
    const x = (i % SIDE) * 2;
    const y = Math.floor(i / SIDE) * 2;
    return (
      ((wide[y * side + x] ?? 0) +
        (wide[y * side + x + 1] ?? 0) +
        (wide[(y + 1) * side + x] ?? 0) +
        (wide[(y + 1) * side + x + 1] ?? 0)) /
      4
    );
  });
}

/** The hues a cover is remembered by: the one that carries the most color, and at most one that is clearly another. */
export function leading(of: readonly Patch[]): number[] {
  const strong = of
    .map(({ color, share }) => ({
      at: hue(color),
      weight: share * Math.max(0, chroma(color) - 0.02),
    }))
    .sort((p, q) => q.weight - p.weight);
  const [first, ...rest] = strong;
  if (!first || first.weight === 0) return [];
  const second = rest.find(
    ({ at, weight }) =>
      Math.abs(between(first.at, at)) > 0.7 && weight > first.weight * 0.18,
  );
  return second ? [first.at, second.at] : [first.at];
}
