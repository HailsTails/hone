import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import { createPathPort } from "../../node/path-port.ts";
import { readVersionOneRepoRoot } from "./version-one-repo-root.ts";

const POSIX = createPathPort({ flavour: "posix", workingDirectory: () => "/work" });

describe("readVersionOneRepoRoot", () => {
  it("gives the given folder as an absolute path when it holds disciplines.json", () => {
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");

    const repoRoot = readVersionOneRepoRoot({ path: POSIX, fileText: { exists }, repo: "shop" });

    expect(repoRoot).toEqual({ outcome: "ok", value: "/work/shop" });
    expect(exists).toHaveBeenCalledExactlyOnceWith({ path: "/work/shop/disciplines.json" });
  });

  it("fails as selection-absent, naming the folder as given, when it holds no disciplines.json", () => {
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("absent");

    const repoRoot = readVersionOneRepoRoot({ path: POSIX, fileText: { exists }, repo: "shop" });

    expect(repoRoot).toEqual({
      outcome: "failed",
      error: { kind: "selection-absent", repo: "shop" },
    });
  });

  it("fails as arguments-invalid when the folder can't be resolved", () => {
    const exists = vi.fn<FileTextPort["exists"]>();
    const resolve = vi.fn<PathPort["resolve"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "working-directory-unusable", path: "shop" },
    });

    const repoRoot = readVersionOneRepoRoot({
      path: { ...POSIX, resolve },
      fileText: { exists },
      repo: "shop",
    });

    expect(repoRoot).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        problem: { kind: "repo-unresolvable", given: "shop" },
      },
    });
    expect(exists).not.toHaveBeenCalled();
  });
});
