/** The collection as the pages show it. */
import { load } from "../content/load.ts";

export const { collection, why, tagline } = load();

/** Every work in the order of the shelf. The first of its kind carries the kind's name. */
export const works = collection.categories.flatMap(({ name, works }) =>
  works.map((work, i) => ({ work, kind: i === 0 ? name : undefined })),
);
export type Entry = (typeof works)[number];

export const tracks = collection.music;
/** A song's row in the list is found by it. */
export const songId = (index: number) => `song-${index + 1}`;
