import type { RichText, Titled } from "../content/types.ts";

export const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
/** A Japanese title of several phrases, each kept whole: it may only be broken after one. */
export function phrases({ title, lang }: Titled) {
  const parts = title.match(/[^、。？！]+[、。？！]*/g) ?? [];
  return lang === "ja" && parts.length > 1
    ? parts.map((p) => `<span class="phrase">${esc(p)}</span>`).join("<wbr/>")
    : esc(title);
}
export const lang = (l?: string) => (l ? ` lang="${l}"` : "");
export const each = <T>(
  all: readonly T[],
  one: (item: T, n: number) => string,
) => all.map(one).join("");
export const rich = (text: RichText) =>
  each(text, (s) =>
    s.strong ? `<strong>${esc(s.text)}</strong>` : esc(s.text),
  );
