import { expect, it } from "vitest";

import { CHECK_INLINE_REACHES, DIRECTIVE_EXTENTS } from "./check-observations.ts";

it("lists how far an inline directive reaches down its file", () => {
  expect(DIRECTIVE_EXTENTS).toEqual(["lines", "to-end-of-file"]);
});

it("lists which checks an inline directive escapes", () => {
  expect(CHECK_INLINE_REACHES).toEqual(["one-check", "every-selected-check"]);
});
