import { expect, it } from "vitest";

import { mapSourceToLines } from "./source-lines.ts";

it("splits a source at every line terminator JavaScript knows, a Windows line break as one", () => {
  const lines = mapSourceToLines("a\r\nb\nc\rd\u2028e\u2029f");

  expect(lines).toEqual(["a", "b", "c", "d", "e", "f"]);
});
