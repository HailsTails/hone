import { describe, expect, it } from "vitest";

import { absoluteRootOf } from "./absolute-root-of.ts";
import { createAbsolutePath } from "./absolute-within.ts";
import { repoPathOf } from "./repo-path-of.ts";

describe("createAbsolutePath", () => {
  it("places a repo path under a posix root", () => {
    const root = absoluteRootOf("/repo");

    const path = createAbsolutePath({ root, file: repoPathOf("src/a.ts") });

    expect(path).toEqual({ outcome: "ok", value: "/repo/src/a.ts" });
  });

  it("places a repo path under a root with a trailing slash", () => {
    const root = absoluteRootOf("/repo/");

    const path = createAbsolutePath({ root, file: repoPathOf("a.ts") });

    expect(path).toEqual({ outcome: "ok", value: "/repo/a.ts" });
  });

  it("places a repo path under the posix root itself", () => {
    const root = absoluteRootOf("/");

    const path = createAbsolutePath({ root, file: repoPathOf("a.ts") });

    expect(path).toEqual({ outcome: "ok", value: "/a.ts" });
  });

  it("places a repo path under a drive root written with forward slashes", () => {
    const root = absoluteRootOf("C:/repo");

    const path = createAbsolutePath({ root, file: repoPathOf("src/a.ts") });

    expect(path).toEqual({ outcome: "ok", value: "C:/repo/src/a.ts" });
  });

  it("places a repo path under a drive root written with backslashes, in backslashes", () => {
    const root = absoluteRootOf("C:\\repo");

    const path = createAbsolutePath({ root, file: repoPathOf("src/a.ts") });

    expect(path).toEqual({ outcome: "ok", value: "C:\\repo\\src\\a.ts" });
  });

  it("places a repo path under a share root, in backslashes", () => {
    const root = absoluteRootOf("\\\\host\\share\\");

    const path = createAbsolutePath({ root, file: repoPathOf("src/a.ts") });

    expect(path).toEqual({ outcome: "ok", value: "\\\\host\\share\\src\\a.ts" });
  });

  it("places a repo path under a posix root with a backslash in a folder name, in slashes", () => {
    const root = absoluteRootOf("/repo\\odd");

    const path = createAbsolutePath({ root, file: repoPathOf("src/a.ts") });

    expect(path).toEqual({ outcome: "ok", value: "/repo\\odd/src/a.ts" });
  });
});
