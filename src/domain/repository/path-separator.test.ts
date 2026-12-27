import { expect, it } from "vitest";

import { mapPathToForwardSlashes, PATH_SEPARATOR } from "./path-separator.ts";

it.each(["src/a.ts", "src\\a.ts"])("finds a path separator in %j", (text) => {
  const found = PATH_SEPARATOR.test(text);

  expect(found).toBe(true);
});

it.each(["a.ts", "src:a.ts"])("finds no path separator in %j", (text) => {
  const found = PATH_SEPARATOR.test(text);

  expect(found).toBe(false);
});

it.each([
  { path: "C:\\work\\rin\\src\\a.ts", written: "C:/work/rin/src/a.ts" },
  { path: "/work/rin/src/a.ts", written: "/work/rin/src/a.ts" },
])("writes $path with forward slashes", ({ path, written }) => {
  const mapped = mapPathToForwardSlashes(path);

  expect(mapped).toBe(written);
});
