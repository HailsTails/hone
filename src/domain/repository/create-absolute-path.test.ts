import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot, isAbsolutePath } from "./absolute-path.ts";
import { createAbsolutePath } from "./create-absolute-path.ts";
import { createRepoPath } from "./repo-path.ts";

describe("createAbsolutePath", () => {
  it("places a repo path under a posix root", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const absolutePath = createAbsolutePath({ root: repoRoot.value, file: aFile.value });

    expect(absolutePath).toBe("/repo/src/a.ts");
  });

  it("places a repo path under a root with a trailing slash", () => {
    const repoRoot = createAbsoluteRoot("/repo/");
    assert(repoRoot.outcome === "ok");
    const aFile = createRepoPath("a.ts");
    assert(aFile.outcome === "ok");

    const absolutePath = createAbsolutePath({ root: repoRoot.value, file: aFile.value });

    expect(absolutePath).toBe("/repo/a.ts");
  });

  it("places a repo path under a drive root written with forward slashes", () => {
    const repoRoot = createAbsoluteRoot("C:/repo");
    assert(repoRoot.outcome === "ok");
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const absolutePath = createAbsolutePath({ root: repoRoot.value, file: aFile.value });

    expect(absolutePath).toBe("C:/repo/src/a.ts");
  });

  it("places a repo path under a drive root written with backslashes, in backslashes", () => {
    const repoRoot = createAbsoluteRoot("C:\\repo");
    assert(repoRoot.outcome === "ok");
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const absolutePath = createAbsolutePath({ root: repoRoot.value, file: aFile.value });

    expect(absolutePath).toBe("C:\\repo\\src\\a.ts");
  });

  it("places a repo path under a share root, in backslashes", () => {
    const shareRoot = createAbsoluteRoot("\\\\host\\share\\");
    assert(shareRoot.outcome === "ok");
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const absolutePath = createAbsolutePath({
      root: shareRoot.value,
      file: aFile.value,
    });

    expect(absolutePath).toBe("\\\\host\\share\\src\\a.ts");
  });

  it("places a repo path under a posix root with a backslash in a folder name, in slashes", () => {
    const backslashedRoot = createAbsoluteRoot("/repo\\odd");
    assert(backslashedRoot.outcome === "ok");
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const absolutePath = createAbsolutePath({
      root: backslashedRoot.value,
      file: aFile.value,
    });

    expect(absolutePath).toBe("/repo\\odd/src/a.ts");
  });

  it("returns text the absolute-path guard accepts", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const aFile = createRepoPath("a.ts");
    assert(aFile.outcome === "ok");

    const verdict = isAbsolutePath(createAbsolutePath({ root: repoRoot.value, file: aFile.value }));

    expect(verdict).toBe(true);
  });
});
