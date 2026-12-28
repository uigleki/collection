import type { RichText } from "../content/types.ts";

export const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const lang = (l?: string) => (l ? ` lang="${l}"` : "");
export const each = <T>(
  all: readonly T[],
  one: (item: T, n: number) => string,
) => all.map(one).join("");
export const rich = (text: RichText) =>
  each(text, (s) =>
    s.strong ? `<strong>${esc(s.text)}</strong>` : esc(s.text),
  );
