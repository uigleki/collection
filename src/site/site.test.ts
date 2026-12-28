import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { fontCharacters } from "../../scripts/cjk-characters.ts";
import { catalog } from "../content/catalog.ts";
import type { WorkMeta } from "../content/collection.ts";
import colors from "../content/song-colors.json" with { type: "json" };
import { coverOf } from "./covers.ts";
import { esc } from "./html.ts";
import { songName, tracks, why, works } from "./shelf.ts";
import { site } from "./site.ts";

const files = await site("/assets/main.js");
const pages = [...files].flatMap(([name, body]) =>
  name.endsWith(".html") ? [{ name, html: String(body) }] : [],
);
const page = (name: string) => String(files.get(name) ?? "");
/** The page itself, without the others it carries. */
const own = (html: string) =>
  html.replace(/<script type="application\/json"[\s\S]*?<\/script>/, "");
const exists = (path: string) => {
  const file = path.replace(/^\//, "") || "index";
  return files.has(file) || files.has(`${file}.html`);
};

describe("the site's files", () => {
  it("has a page for every work, and for every address in the sitemap", () => {
    for (const { work } of works)
      expect(files.has(`works/${work.slug}.html`), work.title).toBe(true);
    const addresses = [
      ...page("sitemap.xml").matchAll(/<loc>https:\/\/[^/<]+([^<]*)<\/loc>/g),
    ].map(([, path]) => path ?? "");
    expect(addresses).toHaveLength(pages.length - 1);
    for (const path of addresses) expect(exists(path), path).toBe(true);
  });

  it("has no link or file reference that leads nowhere", () => {
    for (const { name, html } of pages) {
      const body = own(html);
      const paths = [
        ...body.matchAll(/(?:href|src)="(\/[^"#]*)"/g),
        ...body.matchAll(/url\("?(\/[^")]+)/g),
        ...body.matchAll(/(\/assets\/[^\s"]+) \d+w/g),
      ].map(([, path]) => path ?? "");
      for (const path of paths)
        if (!/^\/(favicon\.svg|assets\/main\.js)$/.test(path))
          expect(exists(path), `${path} on ${name}`).toBe(true);
      for (const [, id] of body.matchAll(/href="\/#([^"]+)"/g))
        expect(page("index.html"), `/#${id} on ${name}`).toContain(
          `<li id="${id}"`,
        );
      const ids = [...body.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const [, id] of body.matchAll(/href="#([^"]+)"/g))
        expect(ids, `#${id} on ${name}`).toContain(id);
    }
  });

  it("carries every other page inside each page", () => {
    for (const { name, html } of pages) {
      const data = html.match(/id="pages">([\s\S]*?)<\/script>/)?.[1] ?? "";
      const others = Object.keys(JSON.parse(data));
      expect(others, name).toHaveLength(
        name === "404.html" ? pages.length - 1 : pages.length - 2,
      );
    }
  });

  it("allows exactly its own inline scripts and styles", () => {
    for (const { name, html } of pages) {
      const inline = [
        ...html.matchAll(/<(?:script|style)>([\s\S]*?)<\/(?:script|style)>/g),
      ].map(
        ([, body]) =>
          `'sha256-${createHash("sha256")
            .update(body ?? "")
            .digest("base64")}'`,
      );
      expect(inline).toHaveLength(2);
      const policy = html.match(/Security-Policy" content="([^"]*)"/)?.[1];
      for (const one of inline) expect(policy, name).toContain(one);
    }
  });
});

describe("what the pages say", () => {
  // docs/adr/0003: the user's writing is copied word for word.
  it("shows every review and the whole essay as they were written", () => {
    for (const { work } of works) {
      const html = own(page(`works/${work.slug}.html`));
      const points = [...work.review, ...(work.shortcomings?.points ?? [])];
      for (const text of [
        work.title,
        work.subtitle,
        ...points.flatMap(({ label, text }) => [label, text]),
      ])
        expect(html).toContain(esc(text));
    }
    const plain = own(page("why.html")).replace(/<[^>]+>/g, "");
    const { opening, sections, closing } = why.data;
    for (const text of [
      ...opening,
      ...sections.flatMap((s) => [
        s.intro,
        ...s.concepts.flatMap((c) =>
          c.explanation.map((e) => ("label" in e ? e.text : e)),
        ),
        s.outro,
      ]),
      ...closing,
    ])
      expect(plain).toContain(esc(text.map((run) => run.text).join("")));
  });

  it("shows every song, in the overview and in the list", () => {
    const html = own(page("index.html")).replace(/<[^>]+>/g, "");
    for (const track of tracks)
      expect(
        html.split(esc(songName(track))).length - 1,
        songName(track),
      ).toBeGreaterThanOrEqual(2);
  });

  it("credits the source of every cover", () => {
    const html = own(page("credits.html"));
    for (const { slug, art } of Object.values<WorkMeta>(catalog.works)) {
      const cover = coverOf(slug);
      expect(Boolean(cover), slug).toBe(Boolean(art));
      if (cover) expect(html).toContain(cover.sourceUrl);
    }
  });
});

describe("song-colors.json", () => {
  it("has every song of the README and no other", () => {
    expect(Object.keys(colors)).toEqual(tracks.map(songName));
  });
  it("has a color for each theme wherever there is a seed", () => {
    for (const [name, own] of Object.entries(colors))
      if (own)
        for (const color of [own.seed, own.light, own.dark])
          expect(color, name).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("the fonts", () => {
  it("hold the Latin text of the pages and nothing else", () => {
    const text = pages
      .map(({ html }) => /<main[\s\S]*<\/main>/.exec(own(html))?.[0] ?? "")
      .join("")
      .replace(/<(?:"[^"]*"|[^">])*>/g, "")
      .replaceAll("&quot;", '"')
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&amp;", "&");
    const latin = (all: Iterable<string>) =>
      [...new Set(all)].filter((c) => /[!-\u2fff]/.test(c)).sort();
    for (const weight of [300, 400, 500]) {
      const file = [...files.keys()].find((f) =>
        f.startsWith(`assets/ubuntu-${weight}-`),
      );
      const font = fontCharacters(files.get(file ?? "") as Buffer);
      expect(latin(font)).toEqual(latin(text));
    }
    expect(text).toContain('"');
  });
  it("draw every Chinese and Japanese character on the pages", () => {
    const font = (name: string) => {
      const file = [...files.keys()].find((f) =>
        f.startsWith(`assets/${name}-`),
      );
      return fontCharacters(files.get(file ?? "") as Buffer);
    };
    const [chinese, japanese] = [font("cjk-sc-400"), font("cjk-jp-400")];
    const light = font("cjk-jp-300");
    for (const { work } of works)
      if (work.lang === "ja")
        for (const c of work.title.match(/[\u3000-\u9fff\uff00-\uffef]/g) ?? [])
          expect(light, `${c} in ${work.title}`).toContain(c);
    for (const track of tracks)
      for (const [text, lang] of [
        [track.title, track.lang],
        [track.artist, track.artistLang],
      ] as const)
        for (const c of text.match(/[\u3000-\u9fff\uff00-\uffef]/g) ?? [])
          expect(
            lang === "ja" ? japanese : chinese,
            `${c} in ${text}`,
          ).toContain(c);
  });
});
