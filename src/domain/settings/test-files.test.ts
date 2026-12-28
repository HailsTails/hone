import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../repository/repo-paths.ts";
import { DEFAULT_TEST_FILES, findTestFileNames, type TestFiles } from "./test-files.ts";

it("names test files by the test and spec suffixes, and integration tests by the integration suffix", () => {
  const defaults = DEFAULT_TEST_FILES;

  expect(defaults).toEqual({
    suffixes: ["test", "spec"],
    folders: [],
    integrationSuffixes: ["integration"],
  });
});

describe("findTestFileNames", () => {
  it.each([
    { file: "web/order.ts", suffix: "web-check" },
    { file: "web/admin/order.ts", suffix: "admin-check" },
    { file: "web/admin/deep/order.ts", suffix: "admin-check" },
    { file: "website/order.ts", suffix: "test" },
    { file: "order.ts", suffix: "test" },
  ])(
    "reads $file by the deepest folder that names its own tests, else by the repository",
    (row) => {
      const paths = { file: row.file, web: "web", admin: "web/admin" };
      assert(areRepoPaths(paths));
      const testFiles: TestFiles = {
        suffixes: ["test"],
        folders: [],
        integrationSuffixes: [],
        inFolders: [
          { within: paths.web, suffixes: ["web-check"], folders: [], integrationSuffixes: [] },
          { within: paths.admin, suffixes: ["admin-check"], folders: [], integrationSuffixes: [] },
        ],
      };

      const { suffixes } = findTestFileNames({ file: paths.file, testFiles });

      expect(suffixes).toEqual([row.suffix]);
    },
  );

  it("reads every file by the repository's names where no folder names its own", () => {
    const paths = { file: "web/order.ts" };
    assert(areRepoPaths(paths));

    const names = findTestFileNames({ file: paths.file, testFiles: DEFAULT_TEST_FILES });

    expect(names).toBe(DEFAULT_TEST_FILES);
  });
});
