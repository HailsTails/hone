import { assert, describe, expect, it } from "vitest";

import { isAbsolutePath } from "./absolute-path.ts";
import { absoluteRootOf } from "./absolute-root-of.ts";
import { absoluteWithin } from "./absolute-within.ts";
import { createRepoPath } from "./repo-path.ts";

describe("absoluteWithin", () => {
  it("places a repo path under a posix root", () => {
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const absolutePath = absoluteWithin({ root: absoluteRootOf("/repo"), file: aFile.value });

    expect(absolutePath).toBe("/repo/src/a.ts");
  });

  it("places a repo path under a root with a trailing slash", () => {
    const aFile = createRepoPath("a.ts");
    assert(aFile.outcome === "ok");

    const absolutePath = absoluteWithin({ root: absoluteRootOf("/repo/"), file: aFile.value });

    expect(absolutePath).toBe("/repo/a.ts");
  });

  it("places a repo path under a drive root written with forward slashes", () => {
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const absolutePath = absoluteWithin({ root: absoluteRootOf("C:/repo"), file: aFile.value });

    expect(absolutePath).toBe("C:/repo/src/a.ts");
  });

  it("places a repo path under a drive root written with backslashes, in backslashes", () => {
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const absolutePath = absoluteWithin({ root: absoluteRootOf("C:\\repo"), file: aFile.value });

    expect(absolutePath).toBe("C:\\repo\\src\\a.ts");
  });

  it("places a repo path under a share root, in backslashes", () => {
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const absolutePath = absoluteWithin({
      root: absoluteRootOf("\\\\host\\share\\"),
      file: aFile.value,
    });

    expect(absolutePath).toBe("\\\\host\\share\\src\\a.ts");
  });

  it("places a repo path under a posix root with a backslash in a folder name, in slashes", () => {
    const aFile = createRepoPath("src/a.ts");
    assert(aFile.outcome === "ok");

    const absolutePath = absoluteWithin({
      root: absoluteRootOf("/repo\\odd"),
      file: aFile.value,
    });

    expect(absolutePath).toBe("/repo\\odd/src/a.ts");
  });

  it("returns text the absolute-path guard accepts", () => {
    const aFile = createRepoPath("a.ts");
    assert(aFile.outcome === "ok");

    const verdict = isAbsolutePath(
      absoluteWithin({ root: absoluteRootOf("/repo"), file: aFile.value }),
    );

    expect(verdict).toBe(true);
  });
});
