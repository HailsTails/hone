import { expect, it } from "vitest";

import { PATH_SEPARATOR } from "./path-separator.ts";

it.each(["src/a.ts", "src\\a.ts"])("finds a path separator in %j", (text) => {
  const found = PATH_SEPARATOR.test(text);

  expect(found).toBe(true);
});

it.each(["a.ts", "src:a.ts"])("finds no path separator in %j", (text) => {
  const found = PATH_SEPARATOR.test(text);

  expect(found).toBe(false);
});
