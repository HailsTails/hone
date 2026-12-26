import { expect, it } from "vitest";

import { escapePatternText } from "./regular-expression.ts";

it("escapes pattern syntax while leaving ordinary path characters alone", () => {
  const path = "a-b/(x)[y]{2}.ts+*?^$|\\end";

  const escaped = escapePatternText(path);

  expect(escaped).toBe("a-b/\\(x\\)\\[y\\]\\{2\\}\\.ts\\+\\*\\?\\^\\$\\|\\\\end");
});
