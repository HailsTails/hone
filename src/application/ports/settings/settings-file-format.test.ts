import { expect, it } from "vitest";

import { PROJECTION_KINDS } from "./settings-file-format.ts";

it("lists the module kinds an ESLint projection is written as", () => {
  expect(PROJECTION_KINDS).toEqual(["mjs", "ts"]);
});
