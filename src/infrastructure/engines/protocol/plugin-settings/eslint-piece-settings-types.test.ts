import { expect, it } from "vitest";

import { REUSED_RULE_SOURCES } from "./eslint-piece-settings-types.ts";

it("lists the packages whose rules a piece can reuse", () => {
  expect(REUSED_RULE_SOURCES).toEqual([
    "eslint",
    "typescript-eslint",
    "typescript-eslint-extended",
  ]);
});
