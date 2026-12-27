import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import type { ListedEntry } from "../../domain/repository/listed-entry.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../domain/repository/repo-paths.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import type { FolderFixtures } from "../../domain/settings/folder-fixtures.ts";
import { DEFAULT_TEST_FILES } from "../../domain/settings/test-files.ts";
import type { VendoredFolder } from "../../domain/settings/vendored.ts";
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

const SETTINGS_FILE = "hone.config.json";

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
  readonly fixtures: readonly FolderFixtures[];
  readonly vendored: readonly VendoredFolder[];
  readonly roots: readonly RepoPath[];
  readonly settingsFile: RepoPath;
}) =>
  readCheckedTree({
    git: createTrackedGit(request),
    fileText: ALL_PRESENT,
    path: POSIX,
    repoRoot: request.repoRoot,
    excluded: request.excluded,
    conventions: {
      ...DEFAULT_CONVENTIONS,
      fixtures: request.fixtures,
      vendored: request.vendored,
    },
    eslintConfigRoots: request.roots,
    settingsFile: request.settingsFile,
  });

describe("readCheckedTree", () => {
  it("gives the tracked files that are present and not excluded, and the declared config roots", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = {
      a: A,
      distB: DIST_B,
      webX: WEB_X,
      dist: DIST,
      packagesWeb: PACKAGES_WEB,
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { a, distB, webX, dist, packagesWeb, settingsFile } = paths;

    const tree = createCheckedTree({
      settingsFile,
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a },
        { kind: "file", path: distB },
        { kind: "file", path: webX },
      ],
      excluded: [dist],
      fixtures: [],
      vendored: [],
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
        unmatchedFixtures: [],
        nestedRepositories: [],
        fixtureFiles: [],
        vendoredFiles: [],
      },
    });
  });

  it("probes only the files git tracks, never an untracked harness folder beside them", () => {
    const settingsFile = createRepoPath(SETTINGS_FILE);
    assert(settingsFile.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const join = vi.fn<PathPort["join"]>().mockReturnValue("/repo/src/a.ts");

    const checkedTree = readCheckedTree({
      settingsFile: settingsFile.value,
      git: createTrackedGit({ entries: [{ kind: "file", path: a.value }] }),
      fileText: { exists },
      path: { join },
      repoRoot: repo.value,
      excluded: [],
      conventions: { ...DEFAULT_CONVENTIONS, fixtures: [] },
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
        vendoredFiles: [],
      },
    });
    expect(join.mock.calls).toEqual([[{ segments: [repo.value, A] }]]);
    expect(exists.mock.calls).toEqual([[{ path: "/repo/src/a.ts" }]]);
  });

  it("leaves out a tracked file that is not on disk", () => {
    const settingsFile = createRepoPath(SETTINGS_FILE);
    assert(settingsFile.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const absent: Pick<FileTextPort, "exists"> = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    };

    const checkedTree = readCheckedTree({
      settingsFile: settingsFile.value,
      git: createTrackedGit({ entries: [{ kind: "file", path: a.value }] }),
      fileText: absent,
      path: POSIX,
      repoRoot: repo.value,
      excluded: [],
      conventions: { ...DEFAULT_CONVENTIONS, fixtures: [] },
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
        vendoredFiles: [],
      },
    });
  });

  it("names each exclude entry that matches no file git tracks, even one whose files are not on disk", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = {
      a: A,
      distB: DIST_B,
      dist: DIST,
      packagesWeb: PACKAGES_WEB,
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { a, distB, dist, packagesWeb, settingsFile } = paths;
    const absent: Pick<FileTextPort, "exists"> = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    };

    const tree = readCheckedTree({
      settingsFile,
      git: createTrackedGit({
        entries: [
          { kind: "file", path: a },
          { kind: "file", path: distB },
        ],
      }),
      fileText: absent,
      path: POSIX,
      repoRoot: repo.value,
      excluded: [dist, packagesWeb],
      conventions: { ...DEFAULT_CONVENTIONS, fixtures: [] },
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
        vendoredFiles: [],
      },
    });
  });

  it("passes over a name Hone can't hold inside an excluded folder, a nested repository or a fixture folder", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = { a: A, webConfig: WEB_CONFIG, vendor: VENDOR, settingsFile: SETTINGS_FILE };
    assert(areRepoPaths(paths));
    const { a, webConfig, vendor, settingsFile } = paths;

    const tree = createCheckedTree({
      settingsFile,
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a },
        { kind: "unheld", name: "vendor/\uDCE9.txt" },
        { kind: "file", path: webConfig },
        { kind: "unheld", name: "packages/web/z\uDCFF.ts" },
        { kind: "unheld", name: "test/test-data/z\uDCFF.ts" },
      ],
      excluded: [vendor],
      fixtures: [{ folders: ["."], names: ["test-data"] }],
      vendored: [],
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
        vendoredFiles: [],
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
    const paths = { a: A, vendor: VENDOR, settingsFile: SETTINGS_FILE };
    assert(areRepoPaths(paths));
    const { a, vendor, settingsFile } = paths;

    const tree = createCheckedTree({
      settingsFile,
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a },
        { kind: "unheld", name },
      ],
      excluded: [vendor],
      fixtures: [],
      vendored: [],
      roots: [],
    });

    expect(tree).toEqual({
      outcome: "failed",
      error: { kind: "git-failed", detail: { kind: "tracked-name-unheld", name } },
    });
  });

  it("fails as a git failure when git cannot list the tracked files", () => {
    const settingsFile = createRepoPath(SETTINGS_FILE);
    assert(settingsFile.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const failing: Pick<GitPort, "trackedEntries"> = {
      trackedEntries: vi.fn<GitPort["trackedEntries"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "git-failed",
          command: "git ls-files",
          fault: { kind: "parser-text", parser: "git", text: "not a repository" },
        },
      }),
    };

    const checkedTree = readCheckedTree({
      settingsFile: settingsFile.value,
      git: failing,
      fileText: ALL_PRESENT,
      path: POSIX,
      repoRoot: repo.value,
      excluded: [],
      conventions: { ...DEFAULT_CONVENTIONS, fixtures: [] },
      eslintConfigRoots: [],
    });

    expect(checkedTree).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        detail: {
          kind: "git-failed",
          command: "git ls-files",
          fault: { kind: "parser-text", parser: "git", text: "not a repository" },
        },
      },
    });
  });

  it("leaves out every file of a folder that tracks its own hone.config.json, holds them unchecked, and names the folder", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = { a: A, webConfig: WEB_CONFIG, webX: WEB_X, settingsFile: SETTINGS_FILE };
    assert(areRepoPaths(paths));
    const { a, webConfig, webX, settingsFile } = paths;

    const tree = createCheckedTree({
      settingsFile,
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a },
        { kind: "file", path: webConfig },
        { kind: "file", path: webX },
      ],
      excluded: [],
      fixtures: [],
      vendored: [],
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
        vendoredFiles: [],
      },
    });
  });

  it("leaves out a declared config root in a folder that tracks its own hone.config.json", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = {
      a: A,
      webConfig: WEB_CONFIG,
      webX: WEB_X,
      packagesWeb: PACKAGES_WEB,
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { a, webConfig, webX, packagesWeb, settingsFile } = paths;

    const tree = createCheckedTree({
      settingsFile,
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a },
        { kind: "file", path: webConfig },
        { kind: "file", path: webX },
      ],
      excluded: [],
      fixtures: [],
      vendored: [],
      roots: [packagesWeb],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [A], unchecked: [WEB_CONFIG, WEB_X], declaredConfigRoots: [] },
        unmatchedExcludes: [],
        unmatchedFixtures: [],
        nestedRepositories: [PACKAGES_WEB],
        fixtureFiles: [],
        vendoredFiles: [],
      },
    });
  });

  it("names no folder whose hone.config.json the settings exclude", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = {
      a: A,
      distConfig: "dist/hone.config.json",
      distB: DIST_B,
      dist: DIST,
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { a, distConfig, distB, dist, settingsFile } = paths;

    const tree = createCheckedTree({
      settingsFile,
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a },
        { kind: "file", path: distConfig },
        { kind: "file", path: distB },
      ],
      excluded: [dist],
      fixtures: [],
      vendored: [],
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
        vendoredFiles: [],
      },
    });
  });

  it("sets a file in a fixture folder aside from the checked files, holds it unchecked and lists it, and keeps a file beside the folder", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = { a: A, orderFixture: "src/fixtures/order.ts", settingsFile: SETTINGS_FILE };
    assert(areRepoPaths(paths));
    const { a, orderFixture, settingsFile } = paths;

    const tree = createCheckedTree({
      settingsFile,
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a },
        { kind: "file", path: orderFixture },
      ],
      excluded: [],
      fixtures: [{ folders: ["."], names: ["fixtures"] }],
      vendored: [],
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
        vendoredFiles: [],
      },
    });
  });

  it("sets a file in a vendored folder aside as vendored, though a fixture folder holds it there too, and passes over a name Hone can't hold", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = {
      a: A,
      sdk: "vendor/sdk",
      sdkClient: "vendor/sdk/client.ts",
      sdkFixture: "vendor/sdk/fixtures/order.ts",
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { a, sdk, sdkClient, sdkFixture, settingsFile } = paths;

    const tree = createCheckedTree({
      settingsFile,
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a },
        { kind: "file", path: sdkClient },
        { kind: "file", path: sdkFixture },
        { kind: "unheld", name: "vendor/sdk/z\uDCFF.ts" },
      ],
      excluded: [],
      fixtures: [{ folders: ["."], names: ["fixtures"] }],
      vendored: [{ folder: sdk, outsideParty: "acme", version: "2.1.0" }],
      roots: [],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: {
          tracked: [A],
          unchecked: ["vendor/sdk/client.ts", "vendor/sdk/fixtures/order.ts"],
          declaredConfigRoots: [],
        },
        unmatchedExcludes: [],
        unmatchedFixtures: [],
        nestedRepositories: [],
        fixtureFiles: [],
        vendoredFiles: ["vendor/sdk/client.ts", "vendor/sdk/fixtures/order.ts"],
      },
    });
  });

  it("lists no fixture file that the settings exclude or a nested repository holds", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = {
      a: A,
      distFixture: "dist/fixtures/order.ts",
      webConfig: WEB_CONFIG,
      webFixture: "packages/web/fixtures/order.ts",
      dist: DIST,
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { a, distFixture, webConfig, webFixture, dist, settingsFile } = paths;

    const tree = createCheckedTree({
      settingsFile,
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a },
        { kind: "file", path: distFixture },
        { kind: "file", path: webConfig },
        { kind: "file", path: webFixture },
      ],
      excluded: [dist],
      fixtures: [{ folders: ["."], names: ["fixtures"] }],
      vendored: [],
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
        vendoredFiles: [],
      },
    });
  });

  it("names each fixtures entry that no tracked file sits in, leaving the defaults out", () => {
    const settingsFile = createRepoPath(SETTINGS_FILE);
    assert(settingsFile.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = { a: A, sample: "src/samples/user.json" };
    assert(areRepoPaths(paths));
    const { a, sample } = paths;

    const tree = createCheckedTree({
      settingsFile: settingsFile.value,
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a },
        { kind: "file", path: sample },
      ],
      excluded: [],
      fixtures: [{ folders: ["."], names: ["fixtures", "samples", "test-data"] }],
      vendored: [],
      roots: [],
    });

    expect(tree).toEqual({
      outcome: "ok",
      value: {
        tree: { tracked: [A], unchecked: ["src/samples/user.json"], declaredConfigRoots: [] },
        unmatchedExcludes: [],
        unmatchedFixtures: [{ folders: ["."], name: "test-data" }],
        nestedRepositories: [],
        fixtureFiles: ["src/samples/user.json"],
        vendoredFiles: [],
      },
    });
  });

  it("names no fixtures entry whose folder the settings exclude or a nested repository holds", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = {
      a: A,
      distHeld: "dist/held/x.ts",
      webConfig: WEB_CONFIG,
      webShelved: "packages/web/shelved/y.ts",
      dist: DIST,
      settingsFile: SETTINGS_FILE,
    };
    assert(areRepoPaths(paths));
    const { a, distHeld, webConfig, webShelved, dist, settingsFile } = paths;

    const tree = createCheckedTree({
      settingsFile,
      repoRoot: repo.value,
      entries: [
        { kind: "file", path: a },
        { kind: "file", path: distHeld },
        { kind: "file", path: webConfig },
        { kind: "file", path: webShelved },
      ],
      excluded: [dist],
      fixtures: [{ folders: ["."], names: ["held", "shelved"] }],
      vendored: [],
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
        vendoredFiles: [],
      },
    });
  });

  it("names no fixtures entry whose tracked files are not on disk", () => {
    const settingsFile = createRepoPath(SETTINGS_FILE);
    assert(settingsFile.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const held = createRepoPath("src/held/x.ts");
    assert(held.outcome === "ok");
    const absent: Pick<FileTextPort, "exists"> = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    };

    const tree = readCheckedTree({
      settingsFile: settingsFile.value,
      git: createTrackedGit({ entries: [{ kind: "file", path: held.value }] }),
      fileText: absent,
      path: POSIX,
      repoRoot: repo.value,
      excluded: [],
      conventions: { ...DEFAULT_CONVENTIONS, fixtures: [{ folders: ["."], names: ["held"] }] },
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
        vendoredFiles: [],
      },
    });
  });

  it("fails naming a declared config root that holds no tracked file, and the settings file the run read", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = { a: A, packagesWeb: PACKAGES_WEB, settingsFile: "config/hone.config.json" };
    assert(areRepoPaths(paths));
    const { a, packagesWeb, settingsFile } = paths;

    const tree = createCheckedTree({
      settingsFile,
      repoRoot: repo.value,
      entries: [{ kind: "file", path: a }],
      excluded: [],
      fixtures: [],
      vendored: [],
      roots: [packagesWeb],
    });

    expect(tree).toEqual({
      outcome: "failed",
      error: {
        kind: "config-root-untracked",
        root: PACKAGES_WEB,
        settingsFile: "config/hone.config.json",
      },
    });
  });

  it("fails naming the first convention folder git tracks no file under, its key and the settings file, taking an excluded folder's files as tracked", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = { a: A, src: "src", web: "Src", docs: "docs", settingsFile: "config/h.json" };
    assert(areRepoPaths(paths));
    const { a, src, web, docs, settingsFile } = paths;

    const tree = readCheckedTree({
      settingsFile,
      git: createTrackedGit({ entries: [{ kind: "file", path: a }] }),
      fileText: ALL_PRESENT,
      path: POSIX,
      repoRoot: repo.value,
      excluded: [src],
      conventions: { ...DEFAULT_CONVENTIONS, casing: [{ folders: [src, web, docs] }] },
      eslintConfigRoots: [],
    });

    expect(tree).toEqual({
      outcome: "failed",
      error: { kind: "convention-folder-untracked", key: "casing", folder: "Src", settingsFile },
    });
  });

  it("fails naming an untracked folder that a fixtures entry or a test files entry lists, with its key", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = {
      source: A,
      samples: "samples",
      server: "server",
      settingsFile: "hone.config.json",
    };
    assert(areRepoPaths(paths));
    const { source, samples, server, settingsFile } = paths;
    const git = createTrackedGit({ entries: [{ kind: "file", path: source }] });
    const testFiles = {
      ...DEFAULT_TEST_FILES,
      inFolders: [{ ...DEFAULT_TEST_FILES, within: server }],
    };

    const fixturesTree = readCheckedTree({
      settingsFile,
      git,
      fileText: ALL_PRESENT,
      path: POSIX,
      repoRoot: repo.value,
      excluded: [],
      conventions: { ...DEFAULT_CONVENTIONS, fixtures: [{ folders: [samples], names: ["cases"] }] },
      eslintConfigRoots: [],
    });
    const testFilesTree = readCheckedTree({
      settingsFile,
      git,
      fileText: ALL_PRESENT,
      path: POSIX,
      repoRoot: repo.value,
      excluded: [],
      conventions: { ...DEFAULT_CONVENTIONS, testFiles },
      eslintConfigRoots: [],
    });

    expect(fixturesTree).toEqual({
      outcome: "failed",
      error: {
        kind: "convention-folder-untracked",
        key: "fixtures",
        folder: "samples",
        settingsFile,
      },
    });
    expect(testFilesTree).toEqual({
      outcome: "failed",
      error: {
        kind: "convention-folder-untracked",
        key: "testFiles",
        folder: "server",
        settingsFile,
      },
    });
  });

  it("takes a folder as untracked when git tracks only a folder or file whose name begins with it", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = { page: "website/page.ts", web: "web", settingsFile: "hone.config.json" };
    assert(areRepoPaths(paths));
    const { page, web, settingsFile } = paths;

    const tree = readCheckedTree({
      settingsFile,
      git: createTrackedGit({ entries: [{ kind: "file", path: page }] }),
      fileText: ALL_PRESENT,
      path: POSIX,
      repoRoot: repo.value,
      excluded: [],
      conventions: { ...DEFAULT_CONVENTIONS, casing: [{ folders: [web] }] },
      eslintConfigRoots: [],
    });

    expect(tree).toEqual({
      outcome: "failed",
      error: { kind: "convention-folder-untracked", key: "casing", folder: "web", settingsFile },
    });
  });

  it("takes a folder as tracked when the only file git tracks under it has a name Hone can't read as a path", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = { vendor: "vendor", settingsFile: "hone.config.json" };
    assert(areRepoPaths(paths));
    const { vendor, settingsFile } = paths;

    const tree = readCheckedTree({
      settingsFile,
      git: createTrackedGit({ entries: [{ kind: "unheld", name: "vendor/\uDCE9.txt" }] }),
      fileText: ALL_PRESENT,
      path: POSIX,
      repoRoot: repo.value,
      excluded: [vendor],
      conventions: { ...DEFAULT_CONVENTIONS, casing: [{ folders: [vendor] }] },
      eslintConfigRoots: [],
    });

    expect(tree.outcome).toBe("ok");
  });
});
