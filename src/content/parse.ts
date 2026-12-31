/**
 * Parses the collection's three Markdown files (README.md, docs/reviews.md and docs/why.md) into plain data.
 * The site shows their text verbatim and adds none of its own, so this module never changes a word; it only locates each part.
 *
 * Runs at build time: the parser is not shipped to the browser.
 */
import type {
  Heading,
  ListItem,
  Paragraph,
  PhrasingContent,
  RootContent,
} from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import type {
  PageMeta,
  ReviewPoint,
  RichText,
  Span,
  WhyConcept,
  WhyData,
  WhyPoint,
  WhySection,
} from "./types.ts";

export interface MediumGroup {
  medium: string;
  titles: string[];
}

export interface SongName {
  artist: string;
  title: string;
}

export interface Readme {
  tagline: string;
  groups: MediumGroup[];
  songs: SongName[];
}

export interface Review {
  subtitle: string;
  points: ReviewPoint[];
  /** The review's shortcomings, under the heading reviews.md gives them. */
  shortcomings?: { heading: string; points: ReviewPoint[] };
}

export interface Why {
  meta: PageMeta;
  data: WhyData;
}

const MUSIC = "Music";
/** README sections that are not part of the collection. */
const OTHER_SECTIONS = new Set(["Documentation", "License"]);

// A soft line break becomes a space: the files put one sentence per line for the linter, and those breaks must not appear on the site.
const flat = (value: string) => value.replace(/\s*\n\s*/g, " ");

/**
 * Inline text as runs, each marked when it is inside strong emphasis.
 * Italics apply only to whole paragraphs (the epigraph, the sign-off), never to part of one, so they are not marked.
 */
function rich(nodes: readonly PhrasingContent[], strong = false): Span[] {
  const spans: Span[] = [];
  const add = (span: Span) => {
    const last = spans.at(-1);
    if (last && last.strong === span.strong) last.text += span.text;
    else spans.push(span);
  };
  const own = (text: string) => add(strong ? { text, strong } : { text });
  for (const node of nodes) {
    if (node.type === "text") own(flat(node.value));
    else if (node.type === "break") own(" ");
    else if (node.type === "emphasis") rich(node.children, strong).forEach(add);
    else if (node.type === "strong") rich(node.children, true).forEach(add);
    else throw new Error(`content: no way to typeset inline ${node.type}`);
  }
  return spans;
}

/** The text of the nodes, without its emphasis. */
const plain = (nodes: readonly PhrasingContent[]) =>
  rich(nodes)
    .map((span) => span.text)
    .join("");

/** The runs with the whitespace at either end removed. */
function trimmed(spans: Span[]): RichText {
  const first = spans[0];
  if (first) first.text = first.text.trimStart();
  const last = spans.at(-1);
  if (last) last.text = last.text.trimEnd();
  return spans.filter((span) => span.text !== "");
}

const parse = (md: string): RootContent[] =>
  fromMarkdown(md).children.filter((node) => node.type !== "html");

/** A heading's text, without the emoji a README section starts with. */
const headingText = (node: Heading) =>
  plain(node.children)
    .replace(/^[^\p{L}\p{N}"'(]+/u, "")
    .trim();

function itemText(item: ListItem): string {
  const [first, ...rest] = item.children;
  if (first?.type !== "paragraph" || rest.length > 0)
    throw new Error("content: a list item must be one line of text");
  return plain(first.children);
}

const DASH = " - ";
/** As the README writes it. */
export const songName = ({ artist, title }: SongName) =>
  `${artist}${DASH}${title}`;
function splitSong(name: string): SongName {
  const at = name.indexOf(DASH);
  if (at < 0) throw new Error(`content: "${name}" is not "artist - title"`);
  return { artist: name.slice(0, at), title: name.slice(at + DASH.length) };
}

export function parseReadme(md: string): Readme {
  const nodes = parse(md);
  let tagline: string | null = null;
  let medium: string | null = null;
  const groups: MediumGroup[] = [];
  const songs: SongName[] = [];

  for (const node of nodes) {
    if (node.type === "heading" && node.depth === 2) {
      const name = headingText(node);
      medium = OTHER_SECTIONS.has(name) ? null : name;
      if (medium && medium !== MUSIC) groups.push({ medium, titles: [] });
    } else if (node.type === "paragraph" && tagline === null && !medium) {
      tagline = plain(node.children);
    } else if (node.type === "list" && medium) {
      const names = node.children.map(itemText);
      if (medium === MUSIC) songs.push(...names.map(splitSong));
      else groups.at(-1)?.titles.push(...names);
    }
  }
  if (!tagline) throw new Error("content: README has no tagline");
  return { tagline, groups, songs };
}

/**
 * A paragraph that starts with a bold label and a colon: **The trick**: …
 * Returns the label and the inline content after the colon.
 */
function labeled(
  node: Paragraph,
): { label: string; rest: PhrasingContent[] } | null {
  const [label, next, ...rest] = node.children;
  if (label?.type !== "strong" || next?.type !== "text") return null;
  if (!next.value.startsWith(":")) return null;
  return {
    label: plain(label.children),
    rest: [{ ...next, value: next.value.slice(1) }, ...rest],
  };
}

/** A labeled paragraph of a review, as plain text. */
function reviewPoint(node: Paragraph): ReviewPoint | null {
  const found = labeled(node);
  return found && { label: found.label, text: plain(found.rest).trim() };
}

/** A labeled paragraph of the essay, keeping its bold runs. */
function whyPoint(node: Paragraph): WhyPoint | null {
  const found = labeled(node);
  return found && { label: found.label, text: trimmed(rich(found.rest)) };
}

function point(item: ListItem): ReviewPoint {
  const [para, ...rest] = item.children;
  const found =
    para?.type === "paragraph" && rest.length === 0 ? reviewPoint(para) : null;
  if (!found) throw new Error("content: a review point is **Label**: text");
  return found;
}

/** A bold label and its colon with no text after: the heading of a list. */
function listHeading(node: RootContent): string | null {
  const found = node.type === "paragraph" ? reviewPoint(node) : null;
  return found?.text === "" ? found.label : null;
}

export function parseReviews(md: string): Map<string, Review> {
  const reviews = new Map<string, Review>();
  let current: Review | null = null;

  for (const node of parse(md)) {
    if (node.type === "heading") {
      current = null;
      if (node.depth === 3) {
        current = { subtitle: "", points: [] };
        reviews.set(plain(node.children), current);
      }
      continue;
    }
    // reviews.md's own title and introduction
    if (!current) continue;

    const heading = current.shortcomings ? null : listHeading(node);
    if (heading !== null) {
      current.shortcomings = { heading, points: [] };
    } else if (node.type === "paragraph" && !current.subtitle) {
      current.subtitle = plain(node.children);
    } else if (node.type === "list") {
      (current.shortcomings ?? current).points.push(
        ...node.children.map(point),
      );
    } else {
      throw new Error(`content: unexpected ${node.type} in a review`);
    }
  }
  return reviews;
}

/** A paragraph entirely in italics: the epigraph, or the sign-off. */
function italicParagraph(node: RootContent | undefined): string | null {
  if (node?.type !== "paragraph" || node.children.length !== 1) return null;
  const [only] = node.children;
  return only?.type === "emphasis" ? plain(only.children) : null;
}

function paragraphs(nodes: readonly RootContent[], where: string): Paragraph[] {
  for (const node of nodes)
    if (node.type !== "paragraph")
      throw new Error(`content: unexpected ${node.type} in ${where}`);
  return nodes as Paragraph[];
}

/** Splits a list of nodes at each heading of the given depth. */
function chapters(nodes: readonly RootContent[], depth: number) {
  const before: RootContent[] = [];
  const parts: { title: string; body: RootContent[] }[] = [];
  for (const node of nodes) {
    if (node.type === "heading" && node.depth === depth)
      parts.push({ title: plain(node.children), body: [] });
    else (parts.at(-1)?.body ?? before).push(node);
  }
  return { before, parts };
}

/**
 * One section of the essay: an intro, its concepts and an outro.
 * The outro has no heading of its own: it is the last paragraph under the last concept's heading.
 */
function section({
  title,
  body,
}: {
  title: string;
  body: RootContent[];
}): WhySection {
  const { before, parts } = chapters(body, 3);
  const [intro, ...extra] = paragraphs(before, title);
  if (!intro || extra.length > 0 || parts.length === 0)
    throw new Error(`content: "${title}" is one intro and its concepts`);
  const lastBody = parts.at(-1)?.body ?? [];
  const outro = lastBody.pop();
  if (outro?.type !== "paragraph" || labeled(outro) || lastBody.length === 0)
    throw new Error(`content: "${title}" must end on a paragraph of its own`);
  const concepts = parts.map(
    (part): WhyConcept => ({
      title: part.title,
      explanation: paragraphs(part.body, part.title).map(
        (p) => whyPoint(p) ?? rich(p.children),
      ),
    }),
  );
  return {
    title,
    intro: rich(intro.children),
    concepts,
    outro: rich(outro.children),
  };
}

/**
 * Parses docs/why.md.
 * Expected structure: the title and its epigraph; then chapters, of which the first is the opening, the last is the closing and each one between is a section; then a thematic break and the sign-off.
 */
export function parseWhy(md: string): Why {
  const nodes = parse(md);
  const [head, epigraph, ...rest] = nodes;
  const description = italicParagraph(epigraph);
  if (head?.type !== "heading" || head.depth !== 1 || !description)
    throw new Error("content: the essay opens on its title and an epigraph");

  const rule = rest.findIndex((node) => node.type === "thematicBreak");
  const footer = italicParagraph(rest[rule + 1]);
  if (rule < 0 || !footer || rest.length !== rule + 2)
    throw new Error("content: the essay ends on a rule and its sign-off");

  const { before, parts } = chapters(rest.slice(0, rule), 2);
  const [first, ...middle] = parts;
  const last = middle.pop();
  if (before.length > 0 || !first || !last)
    throw new Error("content: the essay is an opening, arguments, a close");
  const lines = (part: { title: string; body: RootContent[] }) =>
    paragraphs(part.body, part.title).map((p) => rich(p.children));

  return {
    meta: { title: plain(head.children), description, footer },
    data: {
      opening: lines(first),
      sections: middle.map(section),
      closing: lines(last),
    },
  };
}
