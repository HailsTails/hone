import { expect, it } from "vitest";

import { mapTextToPattern } from "./pattern-text.ts";

it("escapes every character a pattern gives a meaning, and leaves the rest", () => {
  const pattern = mapTextToPattern("a-b.*+?^${}()|[]\\c/d");

  expect(pattern).toBe("a-b\\.\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\c/d");
});

it("escapes pattern syntax while leaving ordinary path characters alone", () => {
  const path = "a-b/(x)[y]{2}.ts+*?^$|\\end";

  const escaped = mapTextToPattern(path);

  expect(escaped).toBe("a-b/\\(x\\)\\[y\\]\\{2\\}\\.ts\\+\\*\\?\\^\\$\\|\\\\end");
});
