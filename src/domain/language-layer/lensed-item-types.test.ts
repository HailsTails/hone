import { expect, it } from "vitest";

import { REVIEW_LENSES } from "./lensed-item-types.ts";

it("lists the review lenses a principle or rule can name", () => {
  expect(REVIEW_LENSES).toEqual([
    "clean-architecture",
    "decomposition",
    "errors-as-data",
    "function-first",
    "naming",
    "ports-handed-in",
    "test-structure",
    "type-soundness",
    "zod-boundary",
  ]);
});
