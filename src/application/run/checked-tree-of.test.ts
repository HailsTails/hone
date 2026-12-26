import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import type { ListedEntry } from "../../domain/repository/listed-entry.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../domain/repository/repo-paths.ts";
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

const VENDOR = "vendor";

const POSIX: Pick<PathPort, "join"> = {
  join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/src/a.ts"),
};

const createTrackedGit = (request: {
  readonly entries: readonly ListedEntry[];
}): Pick<GitPort, "trackedEntries"> => ({
  trackedEntries: vi
    .fn<GitPort["trackedEntries"]>()
    .mockReturnValue({ outcome: "ok", value: request.entries }),
});

const ALL_PRESENT: Pick<FileTextPort, "exists"> = {
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
};

const createCheckedTree = (request: {
  readonly repoRoot: AbsolutePath;
  readonly entries: readonly ListedEntry[];
  readonly excluded: readonly RepoPath[];
  readonly fixtures: readonly string[];
  readonly roots: readonly RepoPath[];
}) =>
  readCheckedTree({
    git: createTrackedGit(request),
    fileText: ALL_PRESENT,
    path: POSIX,
    repoRoot: request.repoRoot,
    excluded: request.excluded,
    fixtures: request.fixtures,
    eslintConfigRoots: request.roots,
  });

describe("readCheckedTree", () => {
  it("gives the tracked files that are present and not excluded, and the declared config roots", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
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

    const tree = createCheckedTree({
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a.value },
        { kind: "file", path: distB.value },
        { kind: "file", path: webX.value },
      ],
      excluded: [dist.value],
      fixtures: [],
      roots: [packagesWeb.value],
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
        unmatchedFixtures: [],
        nestedRepositories: [],
        fixtureFiles: [],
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
      git: createTrackedGit({ entries: [{ kind: "file", path: a.value }] }),
      fileText: { exists },
      path: { join },
      repoRoot: repo.value,
      excluded: [],
      fixtures: [],
      eslintConfigRoots: [],
    });

    expect(checkedTree).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [A], unchecked: [], declaredConfigRoots: [] },
        unmatchedExcludes: [],
        unmatchedFixtures: [],
        nestedRepositories: [],
        fixtureFiles: [],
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
      git: createTrackedGit({ entries: [{ kind: "file", path: a.value }] }),
      fileText: absent,
      path: POSIX,
      repoRoot: repo.value,
      excluded: [],
      fixtures: [],
      eslintConfigRoots: [],
    });

    expect(checkedTree).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
        unmatchedExcludes: [],
        unmatchedFixtures: [],
        nestedRepositories: [],
        fixtureFiles: [],
      },
    });
  });

  it("names each exclude entry that matches no file git tracks, even one whose files are not on disk", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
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

    const tree = readCheckedTree({
      git: createTrackedGit({
        entries: [
          { kind: "file", path: a.value },
          { kind: "file", path: distB.value },
        ],
      }),
      fileText: absent,
      path: POSIX,
      repoRoot: repo.value,
      excluded: [dist.value, packagesWeb.value],
      fixtures: [],
      eslintConfigRoots: [],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [], unchecked: [DIST_B], declaredConfigRoots: [] },
        unmatchedExcludes: [PACKAGES_WEB],
        unmatchedFixtures: [],
        nestedRepositories: [],
        fixtureFiles: [],
      },
    });
  });

  it("passes over a name Hone can't hold inside an excluded folder, a nested repository or a fixture folder", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = { a: A, webConfig: WEB_CONFIG, vendor: VENDOR };
    assert(areRepoPaths(paths));
    const { a, webConfig, vendor } = paths;

    const tree = createCheckedTree({
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a },
        { kind: "unheld", name: "vendor/\uDCE9.txt" },
        { kind: "file", path: webConfig },
        { kind: "unheld", name: "packages/web/z\uDCFF.ts" },
        { kind: "unheld", name: "test/test-data/z\uDCFF.ts" },
      ],
      excluded: [vendor],
      fixtures: ["test-data"],
      roots: [],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [A], unchecked: [WEB_CONFIG], declaredConfigRoots: [] },
        unmatchedExcludes: [],
        unmatchedFixtures: [],
        nestedRepositories: [PACKAGES_WEB],
        fixtureFiles: [],
      },
    });
  });

  it.each([
    { place: "outside every exclude", name: "src/z\uDCFF.ts" },
    { place: "beside an excluded folder that shares its prefix", name: "vendored/\uDCE9.txt" },
    {
      place: "in a folder of generated files, which engines still read",
      name: "src/gen/z\uDCFF.ts",
    },
  ])("stops on a judged name Hone can't hold, $place, naming it", ({ name }) => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = { a: A, vendor: VENDOR };
    assert(areRepoPaths(paths));
    const { a, vendor } = paths;

    const tree = createCheckedTree({
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a },
        { kind: "unheld", name },
      ],
      excluded: [vendor],
      fixtures: [],
      roots: [],
    });

    expect(tree).toEqual({
      outcome: "failed",
      error: { kind: "git-failed", detail: { kind: "tracked-name-unheld", name } },
    });
  });

  it("fails as a git failure when git cannot list the tracked files", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const failing: Pick<GitPort, "trackedEntries"> = {
      trackedEntries: vi.fn<GitPort["trackedEntries"]>().mockReturnValue({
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
      fixtures: [],
      eslintConfigRoots: [],
    });

    expect(checkedTree).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        detail: { kind: "unconverted", text: "git ls-files: not a repository" },
      },
    });
  });

  it("leaves out every file of a folder that tracks its own hone.config.json, holds them unchecked, and names the folder", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const webConfig = createRepoPath(WEB_CONFIG);
    assert(webConfig.outcome === "ok");
    const webX = createRepoPath(WEB_X);
    assert(webX.outcome === "ok");

    const tree = createCheckedTree({
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a.value },
        { kind: "file", path: webConfig.value },
        { kind: "file", path: webX.value },
      ],
      excluded: [],
      fixtures: [],
      roots: [],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [A], unchecked: [WEB_CONFIG, WEB_X], declaredConfigRoots: [] },
        unmatchedExcludes: [],
        unmatchedFixtures: [],
        nestedRepositories: [PACKAGES_WEB],
        fixtureFiles: [],
      },
    });
  });

  it("leaves out a declared config root in a folder that tracks its own hone.config.json", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const webConfig = createRepoPath(WEB_CONFIG);
    assert(webConfig.outcome === "ok");
    const webX = createRepoPath(WEB_X);
    assert(webX.outcome === "ok");
    const packagesWeb = createRepoPath(PACKAGES_WEB);
    assert(packagesWeb.outcome === "ok");

    const tree = createCheckedTree({
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a.value },
        { kind: "file", path: webConfig.value },
        { kind: "file", path: webX.value },
      ],
      excluded: [],
      fixtures: [],
      roots: [packagesWeb.value],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [A], unchecked: [WEB_CONFIG, WEB_X], declaredConfigRoots: [] },
        unmatchedExcludes: [],
        unmatchedFixtures: [],
        nestedRepositories: [PACKAGES_WEB],
        fixtureFiles: [],
      },
    });
  });

  it("names no folder whose hone.config.json the settings exclude", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const distConfig = createRepoPath("dist/hone.config.json");
    assert(distConfig.outcome === "ok");
    const distB = createRepoPath(DIST_B);
    assert(distB.outcome === "ok");
    const dist = createRepoPath(DIST);
    assert(dist.outcome === "ok");

    const tree = createCheckedTree({
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a.value },
        { kind: "file", path: distConfig.value },
        { kind: "file", path: distB.value },
      ],
      excluded: [dist.value],
      fixtures: [],
      roots: [],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: {
          tracked: [A],
          unchecked: ["dist/hone.config.json", DIST_B],
          declaredConfigRoots: [],
        },
        unmatchedExcludes: [],
        unmatchedFixtures: [],
        nestedRepositories: [],
        fixtureFiles: [],
      },
    });
  });

  it("sets a file in a fixture folder aside from the checked files, holds it unchecked and lists it, and keeps a file beside the folder", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const orderFixture = createRepoPath("src/fixtures/order.ts");
    assert(orderFixture.outcome === "ok");

    const tree = createCheckedTree({
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a.value },
        { kind: "file", path: orderFixture.value },
      ],
      excluded: [],
      fixtures: ["fixtures"],
      roots: [],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [A], unchecked: ["src/fixtures/order.ts"], declaredConfigRoots: [] },
        unmatchedExcludes: [],
        unmatchedFixtures: [],
        nestedRepositories: [],
        fixtureFiles: ["src/fixtures/order.ts"],
      },
    });
  });

  it("lists no fixture file that the settings exclude or a nested repository holds", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const distFixture = createRepoPath("dist/fixtures/order.ts");
    assert(distFixture.outcome === "ok");
    const webConfig = createRepoPath(WEB_CONFIG);
    assert(webConfig.outcome === "ok");
    const webFixture = createRepoPath("packages/web/fixtures/order.ts");
    assert(webFixture.outcome === "ok");
    const dist = createRepoPath(DIST);
    assert(dist.outcome === "ok");

    const tree = createCheckedTree({
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a.value },
        { kind: "file", path: distFixture.value },
        { kind: "file", path: webConfig.value },
        { kind: "file", path: webFixture.value },
      ],
      excluded: [dist.value],
      fixtures: ["fixtures"],
      roots: [],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: {
          tracked: [A],
          unchecked: ["dist/fixtures/order.ts", WEB_CONFIG, "packages/web/fixtures/order.ts"],
          declaredConfigRoots: [],
        },
        unmatchedExcludes: [],
        unmatchedFixtures: [],
        nestedRepositories: [PACKAGES_WEB],
        fixtureFiles: [],
      },
    });
  });

  it("names each fixtures entry that no tracked file sits in, leaving the defaults out", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = { a: A, sample: "src/samples/user.json" };
    assert(areRepoPaths(paths));
    const { a, sample } = paths;

    const tree = createCheckedTree({
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a },
        { kind: "file", path: sample },
      ],
      excluded: [],
      fixtures: ["fixtures", "samples", "test-data"],
      roots: [],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [A], unchecked: ["src/samples/user.json"], declaredConfigRoots: [] },
        unmatchedExcludes: [],
        unmatchedFixtures: ["test-data"],
        nestedRepositories: [],
        fixtureFiles: ["src/samples/user.json"],
      },
    });
  });

  it("names no fixtures entry whose folder the settings exclude or a nested repository holds", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const distHeld = createRepoPath("dist/held/x.ts");
    assert(distHeld.outcome === "ok");
    const webConfig = createRepoPath(WEB_CONFIG);
    assert(webConfig.outcome === "ok");
    const webShelved = createRepoPath("packages/web/shelved/y.ts");
    assert(webShelved.outcome === "ok");
    const dist = createRepoPath(DIST);
    assert(dist.outcome === "ok");

    const tree = createCheckedTree({
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a.value },
        { kind: "file", path: distHeld.value },
        { kind: "file", path: webConfig.value },
        { kind: "file", path: webShelved.value },
      ],
      excluded: [dist.value],
      fixtures: ["held", "shelved"],
      roots: [],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: {
          tracked: [A],
          unchecked: ["dist/held/x.ts", WEB_CONFIG, "packages/web/shelved/y.ts"],
          declaredConfigRoots: [],
        },
        unmatchedExcludes: [],
        unmatchedFixtures: [],
        nestedRepositories: [PACKAGES_WEB],
        fixtureFiles: [],
      },
    });
  });

  it("names no fixtures entry whose tracked files are not on disk", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const held = createRepoPath("src/held/x.ts");
    assert(held.outcome === "ok");
    const absent: Pick<FileTextPort, "exists"> = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    };

    const tree = readCheckedTree({
      git: createTrackedGit({ entries: [{ kind: "file", path: held.value }] }),
      fileText: absent,
      path: POSIX,
      repoRoot: repo.value,
      excluded: [],
      fixtures: ["held"],
      eslintConfigRoots: [],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [], unchecked: ["src/held/x.ts"], declaredConfigRoots: [] },
        unmatchedExcludes: [],
        unmatchedFixtures: [],
        nestedRepositories: [],
        fixtureFiles: [],
      },
    });
  });

  it("fails naming a declared config root that holds no tracked file", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const packagesWeb = createRepoPath(PACKAGES_WEB);
    assert(packagesWeb.outcome === "ok");

    const tree = createCheckedTree({
      repoRoot: repo.value,
      entries: [{ kind: "file", path: a.value }],
      excluded: [],
      fixtures: [],
      roots: [packagesWeb.value],
    });

    expect(tree).toEqual({
      outcome: "failed",
      error: { kind: "config-root-untracked", root: PACKAGES_WEB },
    });
  });
});
