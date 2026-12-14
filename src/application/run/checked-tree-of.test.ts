import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { FileTextPort } from "../ports/file-system/file-text-port.ts";
import type { GitPort } from "../ports/git-port.ts";
import type { PathPort } from "../ports/host/path-port.ts";
import { readCheckedTree } from "./checked-tree-of.ts";

const REPO = "/repo";

const A = "src/a.ts";

const PACKAGES_WEB = "packages/web";

const DIST_B = "dist/b.ts";

const WEB_X = "packages/web/x.ts";

const DIST = "dist";

const WEB_CONFIG = "packages/web/hone.config.json";

const DIST_CONFIG = "dist/hone.config.json";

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

const createCheckedTree = (request: {
  readonly repoRoot: AbsolutePath;
  readonly tracked: readonly RepoPath[];
  readonly excluded: readonly RepoPath[];
  readonly roots: readonly RepoPath[];
}) =>
  readCheckedTree({
    git: trackedByGit(request),
    fileText: ALL_PRESENT,
    path: POSIX,
    repoRoot: request.repoRoot,
    excluded: request.excluded,
    eslintConfigRoots: request.roots,
  });

describe("readCheckedTree", () => {
  it("gives the tracked files that are present and not excluded, and the declared config roots", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = everyOk({
      entries: [A, DIST_B, WEB_X, DIST, PACKAGES_WEB] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [a, distB, webX, dist, packagesWeb] = paths.value;

    const tree = createCheckedTree({
      repoRoot: repo.value,
      tracked: [a, distB, webX],
      excluded: [dist],
      roots: [packagesWeb],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: {
          tracked: [A, WEB_X],
          unchecked: [DIST_B],
          declaredConfigRoots: [PACKAGES_WEB],
        },
        unmatchedExcludes: [],
        nestedRepositories: [],
      },
    });
  });

  it("probes only the files git tracks, never an untracked harness folder beside them", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const join = vi.fn<PathPort["join"]>().mockReturnValue("/repo/src/a.ts");

    const checkedTree = readCheckedTree({
      git: trackedByGit({ tracked: [a.value] }),
      fileText: { exists },
      path: { join },
      repoRoot: repo.value,
      excluded: [],
      eslintConfigRoots: [],
    });

    expect(checkedTree).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [A], unchecked: [], declaredConfigRoots: [] },
        unmatchedExcludes: [],
        nestedRepositories: [],
      },
    });
    expect(join.mock.calls).toEqual([[{ segments: [repo.value, A] }]]);
    expect(exists.mock.calls).toEqual([[{ path: "/repo/src/a.ts" }]]);
  });

  it("leaves out a tracked file that is not on disk", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const absent: Pick<FileTextPort, "exists"> = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    };

    const checkedTree = readCheckedTree({
      git: trackedByGit({ tracked: [a.value] }),
      fileText: absent,
      path: POSIX,
      repoRoot: repo.value,
      excluded: [],
      eslintConfigRoots: [],
    });

    expect(checkedTree).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
        unmatchedExcludes: [],
        nestedRepositories: [],
      },
    });
  });

  it("names each exclude entry that matches no file git tracks, even one whose files are not on disk", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = everyOk({
      entries: [A, DIST_B, DIST, PACKAGES_WEB] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [a, distB, dist, packagesWeb] = paths.value;
    const absent: Pick<FileTextPort, "exists"> = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    };

    const tree = readCheckedTree({
      git: trackedByGit({ tracked: [a, distB] }),
      fileText: absent,
      path: POSIX,
      repoRoot: repo.value,
      excluded: [dist, packagesWeb],
      eslintConfigRoots: [],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [], unchecked: [DIST_B], declaredConfigRoots: [] },
        unmatchedExcludes: [PACKAGES_WEB],
        nestedRepositories: [],
      },
    });
  });

  it("fails as a git failure when git cannot list the tracked files", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const failing: Pick<GitPort, "trackedPaths"> = {
      trackedPaths: vi.fn<GitPort["trackedPaths"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "git-failed", command: "git ls-files", detail: "not a repository" },
      }),
    };

    const checkedTree = readCheckedTree({
      git: failing,
      fileText: ALL_PRESENT,
      path: POSIX,
      repoRoot: repo.value,
      excluded: [],
      eslintConfigRoots: [],
    });

    expect(checkedTree).toEqual({
      outcome: "failed",
      error: { kind: "git-failed", detail: "git ls-files: not a repository" },
    });
  });

  it("leaves out every file of a folder that tracks its own hone.config.json, holds them unchecked, and names the folder", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = everyOk({ entries: [A, WEB_CONFIG, WEB_X] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [a, webConfig, webX] = paths.value;

    const tree = createCheckedTree({
      repoRoot: repo.value,
      tracked: [a, webConfig, webX],
      excluded: [],
      roots: [],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [A], unchecked: [WEB_CONFIG, WEB_X], declaredConfigRoots: [] },
        unmatchedExcludes: [],
        nestedRepositories: [PACKAGES_WEB],
      },
    });
  });

  it("leaves out a declared config root in a folder that tracks its own hone.config.json", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = everyOk({
      entries: [A, WEB_CONFIG, WEB_X, PACKAGES_WEB] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [a, webConfig, webX, packagesWeb] = paths.value;

    const tree = createCheckedTree({
      repoRoot: repo.value,
      tracked: [a, webConfig, webX],
      excluded: [],
      roots: [packagesWeb],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [A], unchecked: [WEB_CONFIG, WEB_X], declaredConfigRoots: [] },
        unmatchedExcludes: [],
        nestedRepositories: [PACKAGES_WEB],
      },
    });
  });

  it("names no folder whose hone.config.json the settings exclude", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = everyOk({
      entries: [A, DIST_CONFIG, DIST_B, DIST] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [a, distConfig, distB, dist] = paths.value;

    const tree = createCheckedTree({
      repoRoot: repo.value,
      tracked: [a, distConfig, distB],
      excluded: [dist],
      roots: [],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: {
          tracked: [A],
          unchecked: [DIST_CONFIG, DIST_B],
          declaredConfigRoots: [],
        },
        unmatchedExcludes: [],
        nestedRepositories: [],
      },
    });
  });

  it("fails naming a declared config root that holds no tracked file", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = everyOk({ entries: [A, PACKAGES_WEB] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [a, packagesWeb] = paths.value;

    const tree = createCheckedTree({
      repoRoot: repo.value,
      tracked: [a],
      excluded: [],
      roots: [packagesWeb],
    });

    expect(tree).toEqual({
      outcome: "failed",
      error: { kind: "config-root-untracked", root: PACKAGES_WEB },
    });
  });
});
