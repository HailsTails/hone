import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../repository/repo-paths.ts";
import { findJudgingTestFiles, mapCheckToTestFilesReading } from "./judging-test-files.ts";
import { DEFAULT_TEST_FILES } from "./test-files.ts";

describe("mapCheckToTestFilesReading", () => {
  it.each([
    { check: { scope: "production" }, reading: "read" },
    { check: { conventions: ["generated", "testFiles"] }, reading: "read" },
    { check: { conventions: ["generated"] }, reading: "unread" },
    { check: {}, reading: "unread" },
  ] as const)("finds the test files $reading by $check", ({ check, reading }) => {
    const found = mapCheckToTestFilesReading(check);

    expect(found).toBe(reading);
  });
});

describe("findJudgingTestFiles", () => {
  it("gives the deepest folder's entry", () => {
    const paths = { file: "web/order.ts", web: "web" };
    assert(areRepoPaths(paths));
    const web = { ...DEFAULT_TEST_FILES, within: paths.web };

    const judging = findJudgingTestFiles({
      file: paths.file,
      testFiles: { ...DEFAULT_TEST_FILES, inFolders: [web] },
    });

    expect(judging).toEqual({ reach: "test-files", names: web });
  });

  it("gives nothing for a file no folder's entry holds", () => {
    const paths = { file: "server/order.ts", web: "web" };
    assert(areRepoPaths(paths));

    const judging = findJudgingTestFiles({
      file: paths.file,
      testFiles: {
        ...DEFAULT_TEST_FILES,
        inFolders: [{ ...DEFAULT_TEST_FILES, within: paths.web }],
      },
    });

    expect(judging).toBeUndefined();
  });
});
