import type { RichText, Titled } from "../content/types.ts";

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const CHARACTERS = Object.fromEntries(
  Object.entries(ENTITIES).map(([character, entity]) => [entity, character]),
);
export const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ENTITIES[c as keyof typeof ENTITIES]);
/** What `esc` was given. */
export const unesc = (s: string) =>
  s.replace(/&\w+;/g, (entity) => CHARACTERS[entity] ?? entity);
/** A Japanese title of several phrases, each kept whole: it may only be broken after one. */
export function phrases({ title, lang }: Titled) {
  const parts = title.split(/(?<=[、。？！])(?![、。？！])/);
  return lang === "ja" && parts.length > 1
    ? parts.map((p) => `<span class="phrase">${esc(p)}</span>`).join("<wbr/>")
    : esc(title);
}
export const lang = (l?: string) => (l ? ` lang="${l}"` : "");
export const each = <T>(
  all: readonly T[],
  one: (item: T, index: number) => string,
) => all.map(one).join("");
export const rich = (text: RichText) =>
  each(text, (s) =>
    s.strong ? `<strong>${esc(s.text)}</strong>` : esc(s.text),
  );
