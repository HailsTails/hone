import { expect, it } from "vitest";

import { RELATIVE_SPECIFIER } from "./relative-specifier.ts";

it.each(["./orders.ts", "../domain/orders.ts", ".", ".."])("finds %j relative", (specifier) => {
  const found = RELATIVE_SPECIFIER.test(specifier);

  expect(found).toBe(true);
});

it.each([
  "orders",
  "@acme/orders",
  "#orders",
  ".orders",
  "/orders.ts",
  "...",
  "..orders",
  "src/./orders.ts",
])("finds %j not relative", (specifier) => {
  const found = RELATIVE_SPECIFIER.test(specifier);

  expect(found).toBe(false);
});
