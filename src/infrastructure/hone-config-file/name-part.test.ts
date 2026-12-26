import { expect, it } from "vitest";

import { NAME_PART } from "./name-part.ts";

it.each([
  { text: "domain", fits: true },
  { text: "spec_2-b", fits: true },
  { text: "src/domain", fits: false },
  { text: "test.unit", fits: false },
  { text: "", fits: false },
])("reads $text as one name part: $fits", ({ text, fits }) => {
  const matched = NAME_PART.test(text);

  expect(matched).toBe(fits);
});
