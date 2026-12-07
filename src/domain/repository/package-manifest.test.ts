import { expect, it } from "vitest";

import { PACKAGE_MANIFEST } from "./package-manifest.ts";

it.each([
  { file: "package.json", expected: true },
  { file: "packages/a/package.json", expected: true },
  { file: "package.json.bak", expected: false },
  { file: "apackage.json", expected: false },
  { file: "packages/a/package.jsonc", expected: false },
])("matches $file as a package manifest: $expected", ({ file, expected }) => {
  const matched = PACKAGE_MANIFEST.test(file);

  expect(matched).toBe(expected);
});
