import { assert, describe, expect, it, vi } from "vitest";

import { absoluteRootOf } from "../../domain/repository/absolute-root-of.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { FileTextPort } from "../ports/file-system/file-text-port.ts";
import type { GitPort } from "../ports/git-port.ts";
import type { PathPort } from "../ports/host/path-port.ts";
import { checkedTreeOf } from "./checked-tree-of.ts";

const REPO = absoluteRootOf("/repo");

const A = "src/a.ts";

const PACKAGES_WEB = "packages/web";

const DIST_B = "dist/b.ts";

const WEB_X = "packages/web/x.ts";

const DIST = "dist";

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
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const distB = createRepoPath(DIST_B);
    assert(distB.outcome === "ok");
    const webX = createRepoPath(WEB_X);
    assert(webX.outcome === "ok");
    const dist = createRepoPath(DIST);
    assert(dist.outcome === "ok");
    const packagesWeb = createRepoPath(PACKAGES_WEB);
    assert(packagesWeb.outcome === "ok");

    const treeOverd = treeOver({
      tracked: [a.value, distB.value, webX.value],
      excluded: [dist.value],
      roots: [packagesWeb.value],
    });

    expect(treeOverd).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [a.value, webX.value], declaredConfigRoots: [packagesWeb.value] },
        unmatchedExcludes: [],
      },
    });
  });

  it("probes only the files git tracks, never an untracked harness folder beside them", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");

    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const join = vi.fn<PathPort["join"]>().mockReturnValue("/repo/src/a.ts");
    const checkedTree = checkedTreeOf({
      git: trackedByGit({ tracked: [a.value] }),
      fileText: { exists },
      path: { join },
      repoRoot: REPO,
      excluded: [],
      eslintConfigRoots: [],
    });

    expect(checkedTree).toEqual({
      outcome: "ok",
      value: { tree: { tracked: [a.value], declaredConfigRoots: [] }, unmatchedExcludes: [] },
    });
    expect(join.mock.calls).toEqual([[{ segments: [REPO, a.value] }]]);
    expect(exists.mock.calls).toEqual([[{ path: "/repo/src/a.ts" }]]);
  });

  it("leaves out a tracked file that is not on disk", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");

    const absent: Pick<FileTextPort, "exists"> = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    };
    const checkedTree = checkedTreeOf({
      git: trackedByGit({ tracked: [a.value] }),
      fileText: absent,
      path: POSIX,
      repoRoot: REPO,
      excluded: [],
      eslintConfigRoots: [],
    });

    expect(checkedTree).toEqual({
      outcome: "ok",
      value: { tree: { tracked: [], declaredConfigRoots: [] }, unmatchedExcludes: [] },
    });
  });

  it("names each exclude entry that matches no file git tracks, even one whose files are not on disk", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const distB = createRepoPath(DIST_B);
    assert(distB.outcome === "ok");
    const dist = createRepoPath(DIST);
    assert(dist.outcome === "ok");
    const packagesWeb = createRepoPath(PACKAGES_WEB);
    assert(packagesWeb.outcome === "ok");

    const absent: Pick<FileTextPort, "exists"> = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    };

    const tree = checkedTreeOf({
      git: trackedByGit({ tracked: [a.value, distB.value] }),
      fileText: absent,
      path: POSIX,
      repoRoot: REPO,
      excluded: [dist.value, packagesWeb.value],
      eslintConfigRoots: [],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [], declaredConfigRoots: [] },
        unmatchedExcludes: [packagesWeb.value],
      },
    });
  });

  it("fails as a git failure when git cannot list the tracked files", () => {
    const failing: Pick<GitPort, "trackedPaths"> = {
      trackedPaths: vi.fn<GitPort["trackedPaths"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "git-failed", command: "git ls-files", detail: "not a repository" },
      }),
    };
    const checkedTree = checkedTreeOf({
      git: failing,
      fileText: ALL_PRESENT,
      path: POSIX,
      repoRoot: REPO,
      excluded: [],
      eslintConfigRoots: [],
    });

    expect(checkedTree).toEqual({
      outcome: "failed",
      error: { kind: "git-failed", detail: "git ls-files: not a repository" },
    });
  });

  it("fails naming a declared config root that holds no tracked file", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const packagesWeb = createRepoPath(PACKAGES_WEB);
    assert(packagesWeb.outcome === "ok");

    const treeOverd = treeOver({ tracked: [a.value], excluded: [], roots: [packagesWeb.value] });

    expect(treeOverd).toEqual({
      outcome: "failed",
      error: { kind: "config-root-untracked", root: packagesWeb.value },
    });
  });
});
