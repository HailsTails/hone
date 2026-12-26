import { expect, it } from "vitest";

import { NAME_PART } from "./name-part.ts";

it.each([
  { name: "api_v2-client", accepted: true },
  { name: "src/api", accepted: false },
  { name: "", accepted: false },
])("checks whether $name is one name part", ({ name, accepted }) => {
  const matches = NAME_PART.test(name);

  expect(matches).toBe(accepted);
});
