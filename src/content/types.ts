export interface PageMeta {
  title: string;
  description: string;
  footer: string;
}

export interface ReviewPoint {
  label: string;
  text: string;
}

/**
 * BCP-47 language of a title that is not Latin.
 * Set by hand per title and never detected: Han unification means 少女終末旅行 and 世末积雨云 are both kanji-only yet need different regional letterforms and line-breaking (DESIGN.md).
 */
export type TitleLang = "ja" | "zh-Hans";

/** An item whose title is shown in its original language. */
export interface Titled {
  title: string;
  subtitle: string;
  lang?: TitleLang;
}

export interface Work extends Titled {
  /**
   * The work's stable identifier, set in src/content/catalog.ts.
   * The work page's URL, the cover asset's file name and the cover's flight between pages (src/client/flight.ts) are all keyed by it.
   */
  slug: string;
  /**
   * The color the work itself is known by (heroine, key visual, studio branding).
   * Chosen by hand, never sampled from the cover.
   * It colors a work that has no cover, and the light of one whose cover has no color.
   */
  accent: string;
  readonly review: readonly ReviewPoint[];
  /** The review's shortcomings, under the heading reviews.md gives them. */
  readonly shortcomings?: {
    readonly heading: string;
    readonly points: readonly ReviewPoint[];
  };
}

/** A work's cover art, as scripts/fetch-covers.ts records it. */
export interface CoverMeta {
  slug: string;
  /** The largest file's size, px. */
  width: number;
  height: number;
  /** The width of each file, ascending; the last is `width`. */
  widths: readonly number[];
  /** base64 thumbhash of the art, decoded into its placeholder. */
  thumbhash: string;
  credit: string;
  sourceUrl: string;
}

export interface WorkCategory {
  name: string;
  readonly works: readonly Work[];
}

export interface Track extends Titled {
  /** The performer's name, in its original spelling. */
  artist: string;
  /**
   * Language of the performer's name, set separately from the song's: 凛々咲 sings "Letters From Heaven", and 朝香智子 sings "post-script".
   * A single `lang` for both would render a Latin title in Japanese letterforms, or a Japanese name in Simplified-Chinese ones.
   */
  artistLang?: TitleLang;
}

/** song-colors.json: by "artist - title", the color a song's cover art is known by, and what scripts/song-colors.ts makes of it for each theme. Null where the cover has no color. */
export type SongColors = Record<
  string,
  { seed: string; light: string; dark: string } | null
>;

/** A run of the essay's text, and whether the essay sets it in bold. */
export interface Span {
  text: string;
  strong?: true;
}

/** A paragraph of the essay as runs of text: bold is the only inline mark the site renders. */
export type RichText = readonly Span[];

/** A paragraph that starts with a bold label: **The trick**: … */
export interface WhyPoint {
  label: string;
  text: RichText;
}

export interface WhyConcept {
  title: string;
  readonly explanation: readonly (RichText | WhyPoint)[];
}

export interface WhySection {
  title: string;
  intro: RichText;
  readonly concepts: readonly WhyConcept[];
  outro: RichText;
}

export interface WhyData {
  readonly opening: readonly RichText[];
  readonly sections: readonly WhySection[];
  readonly closing: readonly RichText[];
}
