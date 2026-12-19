/**
 * Which CJK characters the site uses, and which ones a font file can draw.
 */
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { brotliDecompressSync } from "node:zlib";
import { SOURCES as MARKDOWN } from "../src/content/load.ts";

const SRC = resolve(import.meta.dirname, "../src");

// CJK / kana / full-width ranges — everything the CJK faces should cover.
// Written as escapes: normalizing the file replaces a literal compatibility ideograph (U+F900) with its unified form (U+8C48), which moves the start of that range.
const CJK =
  /[\u3000-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/gu;

/** Every CJK character in src/ and in the Markdown files the site's text comes from. */
export async function siteCharacters(): Promise<Set<string>> {
  const source = (await readdir(SRC, { recursive: true }))
    .filter((name) => /\.tsx?$/.test(name))
    .map((name) => resolve(SRC, name));
  const files = [...source, ...Object.values(MARKDOWN)];
  const texts = await Promise.all(files.map((file) => readFile(file, "utf8")));
  return new Set(texts.flatMap((text) => text.match(CJK) ?? []));
}

/**
 * The characters a WOFF2 file maps to a glyph.
 * Read from the file itself, so no separate list can disagree with it.
 * Only a format 4 character map is read: it covers the Basic Multilingual Plane, which contains every range in CJK.
 */
export function fontCharacters(woff2: Buffer): Set<string> {
  const cmap = cmapTable(woff2);
  const subtables = Array.from({ length: cmap.readUInt16BE(2) }, (_, i) =>
    cmap.subarray(cmap.readUInt32BE(4 + i * 8 + 4)),
  );
  const map = subtables.find((table) => table.readUInt16BE(0) === 4);
  if (!map) throw new Error("the font has no format 4 character map");

  const characters = new Set<string>();
  const size = map.readUInt16BE(6); // two bytes per segment
  const ends = 14;
  const starts = ends + size + 2;
  const deltas = starts + size;
  const offsets = deltas + size;
  for (let at = 0; at < size; at += 2) {
    const start = map.readUInt16BE(starts + at);
    const end = map.readUInt16BE(ends + at);
    const delta = map.readUInt16BE(deltas + at);
    const offset = map.readUInt16BE(offsets + at);
    for (let code = start; code <= end && code < 0xffff; code++) {
      // A nonzero offset counts from its own position in the table.
      const entry = offset
        ? map.readUInt16BE(offsets + at + offset + (code - start) * 2)
        : code;
      // Glyph 0 is the missing-glyph box.
      if (entry && (entry + delta) & 0xffff)
        characters.add(String.fromCharCode(code));
    }
  }
  return characters;
}

/** The character map table (https://www.w3.org/TR/WOFF2/#table_dir_format). */
function cmapTable(woff2: Buffer): Buffer {
  if (woff2.toString("latin1", 0, 4) !== "wOF2")
    throw new Error("not a WOFF2 file");
  let at = 48;
  // UIntBase128: seven bits per byte, the high bit set on all but the last.
  const readLength = () => {
    let value = 0;
    let byte: number;
    do {
      byte = woff2.readUInt8(at++);
      value = value * 128 + (byte & 0x7f);
    } while (byte & 0x80);
    return value;
  };

  let start = 0;
  let cmap: { start: number; length: number } | undefined;
  for (let left = woff2.readUInt16BE(12); left > 0; left--) {
    const flags = woff2.readUInt8(at++);
    const tag = flags & 0x3f;
    if (tag === 0x3f) at += 4; // an uncommon table spells out its name
    const version = flags >> 6;
    let length = readLength();
    // The two glyph outline tables (10 and 11) are transformed unless the version is 3; every other table is transformed unless it is 0.
    const transformed =
      tag === 10 || tag === 11 ? version !== 3 : version !== 0;
    if (transformed) length = readLength();
    if (tag === 0) cmap = { start, length };
    start += length;
  }
  if (!cmap) throw new Error("the font has no character map");
  const tables = brotliDecompressSync(
    woff2.subarray(at, at + woff2.readUInt32BE(20)),
  );
  return tables.subarray(cmap.start, cmap.start + cmap.length);
}
