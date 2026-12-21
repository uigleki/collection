import { describe, expect, it } from "vitest";
import { data, displayLines, textOf } from "./why.ts";

// The essay is shown verbatim from docs/why.md (docs/adr/0003).
// The home page's two split sentences (displayLines) are the only text typed into the code instead of parsed from the essay, so they are the only text that could differ from it.
// These tests compare them with the essay.
describe("displayLines", () => {
  it("opening equals the essay's first sentence", () => {
    expect(displayLines.opening.join(" ")).toBe(textOf(data.opening[0] ?? []));
  });

  it("closing equals the essay's last sentence", () => {
    expect(displayLines.closing.join(" ")).toBe(
      textOf(data.closing.at(-1) ?? []),
    );
  });
});
