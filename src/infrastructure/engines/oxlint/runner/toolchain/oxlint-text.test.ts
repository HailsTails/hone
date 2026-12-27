import { expect, it } from "vitest";

import { createOxlintText } from "./oxlint-text.ts";

it("passes Oxlint's own words on, untouched, as Oxlint's", () => {
  const text = createOxlintText({ text: "Failed to open file\n  a.ts" });

  expect(text).toEqual({
    kind: "parser-text",
    parser: "oxlint",
    text: "Failed to open file\n  a.ts",
  });
});
