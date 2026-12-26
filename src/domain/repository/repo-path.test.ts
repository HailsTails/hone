import { describe, expect, it } from "vitest";

import { createRepoPath, isRepoPath, isRepoPathText } from "./repo-path.ts";

const ACCEPTED = [
  "a.ts",
  "src/a.ts",
  "é.ts",
  "src/\uFFFD.ts",
  "src/\u{1F600}.ts",
  "src/.hidden/a.ts",
  "a..b.ts",
  "packages/hone/core/values/repo-path.ts",
];

const REFUSED = [
  "",
  "/a.ts",
  "/home/user/repo/a.ts",
  ".",
  "..",
  "./a.ts",
  "a/./b.ts",
  "a/.",
  "../a.ts",
  "a/../b.ts",
  "a/..",
  "a//b.ts",
  "a/",
  "a\\b.ts",
  "C:\\repo\\a.ts",
  "C:/x",
  "c:/x",
  "C:x",
  "C:",
  "a\nb.ts",
  "a\rb.ts",
  "a\u0000b.ts",
  "src/a.ts\n",
  "src/z\uDCFF.ts",
  "src/\uD83D.ts",
];

describe("isRepoPathText", () => {
  it.each(ACCEPTED)("is repo-path for %j", (text) => {
    const verdict = isRepoPathText({ text });

    expect(verdict).toBe("repo-path");
  });

  it.each(REFUSED)("is not-repo-path for %j", (text) => {
    const verdict = isRepoPathText({ text });

    expect(verdict).toBe("not-repo-path");
  });
});

describe("isRepoPath", () => {
  it.each(ACCEPTED)("accepts %j", (text) => {
    const recognised = isRepoPath(text);

    expect(recognised).toBe(true);
  });

  it.each(REFUSED)("refuses %j", (text) => {
    const recognised = isRepoPath(text);

    expect(recognised).toBe(false);
  });
});

describe("createRepoPath", () => {
  it("builds a repo path from repo-relative text written in code", () => {
    const repoPath = createRepoPath("src/a.ts");

    expect(repoPath).toEqual({ outcome: "ok", value: "src/a.ts" });
  });
});
