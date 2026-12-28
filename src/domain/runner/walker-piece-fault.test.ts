import { expect, it } from "vitest";

import { UNTYPED_FILE_ANSWERS, WALKER_CONTRACTS } from "./walker-piece-fault.ts";

it("lists the walker contract's members whose answer the runner reads", () => {
  expect(WALKER_CONTRACTS).toEqual([
    "module-check",
    "prepared-check",
    "per-file-check",
    "file-check",
    "observers",
    "hits",
  ]);
});

it("lists the answers to a file that need no types", () => {
  expect(UNTYPED_FILE_ANSWERS).toEqual(["complete", "syntax", "code-lines"]);
});
