/**
 * How each title is set: its lines on a narrow screen, grouped into the lines of a wide one, each with its width in ems in the title face.
 * Every line is as wide as the page, so its width decides its size.
 */
export type Line = [text: string, em: number];
export interface Setting {
  wide: { em: number; lines: Line[] }[];
}
const one = (em: number, ...lines: Line[]) => ({ em, lines });
export const settings: Record<string, Setting> = {
  bakemonogatari: { wide: [one(2.94, ["化物語", 2.94])] },
  nisemonogatari: { wide: [one(2.94, ["偽物語", 2.94])] },
  "hi-score-girl": {
    wide: [one(7.35, ["ハイスコア", 4.54], ["ガール", 2.84])],
  },
  "girls-last-tour": {
    wide: [one(5.85, ["少女", 1.97], ["終末", 1.97], ["旅行", 1.97])],
  },
  fireworks: {
    wide: [
      one(6.2, ["打ち上げ花火、", 6.2]),
      one(6.3, ["下から見るか？", 6.3]),
      one(6.3, ["横から見るか？", 6.3]),
    ],
  },
  "penguin-highway": {
    wide: [one(8.55, ["ペンギン・", 4.12], ["ハイウェイ", 4.46])],
  },
  "charlie-chocolate-factory": {
    wide: [
      one(6.81, ["Charlie", 3.22], ["and the", 3.41]),
      one(8.22, ["Chocolate", 4.59], ["Factory", 3.45]),
    ],
  },
  "to-the-moon": { wide: [one(5.65, ["To the", 2.85], ["Moon", 2.62])] },
  "edith-finch": {
    wide: [
      one(6.45, ["What", 2.44], ["Remains", 3.83]),
      one(6.18, ["of Edith", 3.58], ["Finch", 2.42]),
    ],
  },
  "finding-paradise": {
    wide: [one(7.4, ["Finding", 3.34], ["Paradise", 3.88])],
  },
  "steins-gate": { wide: [one(5.15, ["Steins;", 3.02], ["Gate", 2.16])] },
  "7-years-from-now": {
    wide: [one(6.83, ["7年後で", 3.39], ["待ってる", 3.47])],
  },
  astlibra: { wide: [one(8.69, ["ASTLIBRA", 4.67], ["Revision", 3.84])] },
  kantoku: { wide: [one(3.48, ["カントク", 3.48])] },
};
