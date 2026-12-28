/** Colors in OKLab, where two that lie far apart look different, and where a mix of two looks like it lies between them. */

export type Color = [lightness: number, a: number, b: number];

const linear = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const gamma = (v: number) =>
  v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;

/** From sRGB, 0 to 1. */
export function fromRgb(r: number, g: number, b: number): Color {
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

/** To sRGB, 0 to 255. */
export function toRgb([L, a, b]: Color): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const byte = (v: number) =>
    Math.round(gamma(Math.max(0, Math.min(1, v))) * 255);
  return [
    byte(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    byte(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    byte(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

export function fromHex(hex: string): Color {
  const n = Number.parseInt(hex.slice(1), 16);
  return fromRgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

export const chroma = ([, a, b]: Color) => Math.hypot(a, b);
export const hue = ([, a, b]: Color) => Math.atan2(b, a);
export const polar = (l: number, c: number, h: number): Color => [
  l,
  c * Math.cos(h),
  c * Math.sin(h),
];
/** How far one hue is from another, -π to π. */
export const between = (from: number, to: number) => {
  const d = to - from;
  return Math.atan2(Math.sin(d), Math.cos(d));
};
/** The mean of several colors, each with its weight. */
export function mix(parts: readonly [Color, number][]): Color {
  const out: Color = [0, 0, 0];
  let sum = 0;
  for (const [color, weight] of parts) {
    sum += weight;
    for (const k of [0, 1, 2] as const) out[k] += color[k] * weight;
  }
  return [out[0] / sum, out[1] / sum, out[2] / sum];
}
