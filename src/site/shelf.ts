/** The collection as the pages show it. */
import { load } from "../content/load.ts";
import colors from "../content/song-colors.json" with { type: "json" };
import type { SongColors, Track } from "../content/types.ts";

export const { collection, why, tagline } = load();

/** Every work in the order of the shelf. The first of its kind carries the kind's name. */
export const works = collection.categories.flatMap(({ name, works }) =>
  works.map((work, i) => ({ work, kind: i === 0 ? name : undefined })),
);
export type Entry = (typeof works)[number];

export const tracks = collection.music;
/** As the README writes it. */
export const songName = ({ artist, title }: Track) => `${artist} - ${title}`;

/** Its color in each theme, or null for one whose cover has none. */
export function colorsOf(track: Track) {
  const own = (colors as SongColors)[songName(track)];
  if (own === undefined)
    throw new Error(`song-colors.json does not have ${songName(track)}`);
  return own;
}
