import { expect, it } from "vitest";

import { mapTextToPattern } from "./pattern-text.ts";

it("escapes every character a pattern gives a meaning, and leaves the rest", () => {
  const pattern = mapTextToPattern("a-b.*+?^${}()|[]\\c/d");

  expect(pattern).toBe("a-b\\.\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\c/d");
});
