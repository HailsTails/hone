import { expect, it } from "vitest";

import { areAbsolutePaths } from "./absolute-paths.ts";

it("accepts absolute roots on different platforms", () => {
  const paths = { repo: "/work", install: "C:/tools" };

  const valid = areAbsolutePaths(paths);

  expect(valid).toBe(true);
});

it("refuses a relative path among absolute roots", () => {
  const paths = { repo: "/work", install: "tools" };

  const valid = areAbsolutePaths(paths);

  expect(valid).toBe(false);
});
