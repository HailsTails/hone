import { describe, expect, it, vi } from "vitest";

import { absoluteRootOf } from "../../domain/repository/absolute-root-of.ts";
import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { FileTextPort } from "../ports/file-system/file-text-port.ts";
import type { GitPort } from "../ports/git-port.ts";
import type { PathPort } from "../ports/host/path-port.ts";
import { checkedTreeOf } from "./checked-tree-of.ts";

const REPO = absoluteRootOf("/repo");

const A = repoPathOf("src/a.ts");

const PACKAGES_WEB = repoPathOf("packages/web");

const DIST_B = repoPathOf("dist/b.ts");

const WEB_X = repoPathOf("packages/web/x.ts");

const DIST = repoPathOf("dist");

const POSIX: Pick<PathPort, "join"> = {
  join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/src/a.ts"),
};

const trackedByGit = (request: {
  readonly tracked: readonly RepoPath[];
}): Pick<GitPort, "trackedPaths"> => ({
  trackedPaths: vi
    .fn<GitPort["trackedPaths"]>()
    .mockReturnValue({ outcome: "ok", value: request.tracked }),
});

const ALL_PRESENT: Pick<FileTextPort, "exists"> = {
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
};

const treeOver = (request: {
  readonly tracked: readonly RepoPath[];
  readonly excluded: readonly RepoPath[];
  readonly roots: readonly RepoPath[];
}) =>
  checkedTreeOf({
    git: trackedByGit(request),
    fileText: ALL_PRESENT,
    path: POSIX,
    repoRoot: REPO,
    excluded: request.excluded,
    eslintConfigRoots: request.roots,
  });

describe("checkedTreeOf", () => {
  it("gives the tracked files that are present and not excluded, and the declared config roots", () => {
    expect(
      treeOver({ tracked: [A, DIST_B, WEB_X], excluded: [DIST], roots: [PACKAGES_WEB] }),
    ).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [A, WEB_X], declaredConfigRoots: [PACKAGES_WEB] },
        unmatchedExcludes: [],
      },
    });
  });

  it("probes only the files git tracks, never an untracked harness folder beside them", () => {
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const join = vi.fn<PathPort["join"]>().mockReturnValue("/repo/src/a.ts");
    expect(
      checkedTreeOf({
        git: trackedByGit({ tracked: [A] }),
        fileText: { exists },
        path: { join },
        repoRoot: REPO,
        excluded: [],
        eslintConfigRoots: [],
      }),
    ).toEqual({
      outcome: "ok",
      value: { tree: { tracked: [A], declaredConfigRoots: [] }, unmatchedExcludes: [] },
    });
    expect(join.mock.calls).toEqual([[{ segments: [REPO, A] }]]);
    expect(exists.mock.calls).toEqual([[{ path: "/repo/src/a.ts" }]]);
  });

  it("leaves out a tracked file that is not on disk", () => {
    const absent: Pick<FileTextPort, "exists"> = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    };
    expect(
      checkedTreeOf({
        git: trackedByGit({ tracked: [A] }),
        fileText: absent,
        path: POSIX,
        repoRoot: REPO,
        excluded: [],
        eslintConfigRoots: [],
      }),
    ).toEqual({
      outcome: "ok",
      value: { tree: { tracked: [], declaredConfigRoots: [] }, unmatchedExcludes: [] },
    });
  });

  it("names each exclude entry that matches no file git tracks, even one whose files are not on disk", () => {
    const absent: Pick<FileTextPort, "exists"> = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    };

    const tree = checkedTreeOf({
      git: trackedByGit({ tracked: [A, DIST_B] }),
      fileText: absent,
      path: POSIX,
      repoRoot: REPO,
      excluded: [DIST, PACKAGES_WEB],
      eslintConfigRoots: [],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: { tree: { tracked: [], declaredConfigRoots: [] }, unmatchedExcludes: [PACKAGES_WEB] },
    });
  });

  it("fails as a git failure when git cannot list the tracked files", () => {
    const failing: Pick<GitPort, "trackedPaths"> = {
      trackedPaths: vi.fn<GitPort["trackedPaths"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "git-failed", command: "git ls-files", detail: "not a repository" },
      }),
    };
    expect(
      checkedTreeOf({
        git: failing,
        fileText: ALL_PRESENT,
        path: POSIX,
        repoRoot: REPO,
        excluded: [],
        eslintConfigRoots: [],
      }),
    ).toEqual({
      outcome: "failed",
      error: { kind: "git-failed", detail: "git ls-files: not a repository" },
    });
  });

  it("fails naming a declared config root that holds no tracked file", () => {
    expect(treeOver({ tracked: [A], excluded: [], roots: [PACKAGES_WEB] })).toEqual({
      outcome: "failed",
      error: { kind: "config-root-untracked", root: PACKAGES_WEB },
    });
  });
});
