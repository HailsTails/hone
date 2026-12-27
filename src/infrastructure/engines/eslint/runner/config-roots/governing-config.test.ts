import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import type {
  ConfigFileSearch,
  FolderConfigFiles,
  IgnoredState,
  QueryInstance,
} from "../eslint-port/config-reading.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import type { EslintPort } from "../toolchain/eslint-instance.ts";
import type { EslintMajorBoundary } from "../toolchain/eslint-major-boundary.ts";
import {
  readBrokenConfigVerdict,
  cachedGoverningIgnores,
  type GoverningIgnores,
  type GoverningLookup,
  governingConfigIgnores,
  type GoverningConfig,
  readConfigFilesAbove,
} from "./governing-config.ts";

const SILENT_BOUNDARY: EslintMajorBoundary = {
  nearestLookup: { flags: [] },
  declarationText: "declare const projection: readonly unknown[];\nexport default projection;\n",
};

const REPO_ROOT = "/repo";
const PACKAGE_FOLDER = "/repo/packages/a";
const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/elsewhere" });

const FIXTURE_FILE = "fixtures/bad/b.ts";
const PACKAGE_FIXTURE_FILE = "packages/a/fixtures/bad/p.ts";

const BROKEN_FIXTURE_CONFIG = "/repo/fixtures/bad/eslint.config.mjs";
const BROKEN_PACKAGE_FIXTURE_CONFIG = "/repo/packages/a/fixtures/bad/eslint.config.mjs";

const ROOT_CONFIG: ConfigFileSearch = { kind: "found", path: "/repo/eslint.config.mjs" };
const PACKAGE_CONFIG: ConfigFileSearch = {
  kind: "found",
  path: "/repo/packages/a/eslint.config.mjs",
};

const ROOT_GOVERNING = { configFile: "/repo/eslint.config.mjs" } satisfies Omit<
  GoverningConfig,
  "folder"
>;
const PACKAGE_GOVERNING = {
  configFile: "/repo/packages/a/eslint.config.mjs",
} satisfies Omit<GoverningConfig, "folder">;

const FILE_IGNORED: Result<IgnoredState, RunnerFailure> = { outcome: "ok", value: "ignored" };

const portOver = (ignoredByConfig: EslintPort["ignoredByConfig"]): EslintPort => ({
  boundary: SILENT_BOUNDARY,
  reusedRuleSources: {
    readPeers: vi.fn<ReusedRuleSourcesPort["readPeers"]>(),
    read: vi.fn<ReusedRuleSourcesPort["read"]>(),
  },
  createQueryInstance: vi.fn<EslintPort["createQueryInstance"]>(),
  createGovernanceInstance: vi.fn<EslintPort["createGovernanceInstance"]>(),
  lintSourceCases: vi.fn<EslintPort["lintSourceCases"]>(),
  ignoredByConfig,
  ignoredByPatterns: vi.fn<EslintPort["ignoredByPatterns"]>(),
});

const createLookup = (request: {
  readonly folderConfigFiles: FolderConfigFiles;
  readonly governingIgnoreOf: GoverningIgnores;
  readonly repoRoot: AbsolutePath;
}): GoverningLookup => ({
  ...request,
  path: PATH,
});

describe("governingConfigIgnores, whether a governing config really ignores a path", () => {
  it("asks about a folder through a probe file in it that the question itself matches, so only a real ignore answers ignored", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const rootGoverning = { ...ROOT_GOVERNING, folder: repoRoot.value };
    const fixturesBad = createRepoPath("fixtures/bad");
    assert(fixturesBad.outcome === "ok");
    const ignoredByConfig = vi.fn<EslintPort["ignoredByConfig"]>().mockResolvedValue(FILE_IGNORED);

    const answer = await governingConfigIgnores({
      eslint: portOver(ignoredByConfig),
      governing: rootGoverning,
      target: { kind: "folder", path: fixturesBad.value },
    });

    expect({ answer, asked: ignoredByConfig.mock.calls }).toEqual({
      answer: "ignored",
      asked: [
        [
          {
            configFile: "/repo/eslint.config.mjs",
            cwd: "/repo",
            path: "fixtures/bad/hone-folder-probe",
          },
        ],
      ],
    });
  });

  it("asks about a file by its own path", async () => {
    const fileChecked: Result<IgnoredState, RunnerFailure> = { outcome: "ok", value: "checked" };
    const packageFolder = createAbsoluteRoot(PACKAGE_FOLDER);
    assert(packageFolder.outcome === "ok");
    const packageGoverning = { ...PACKAGE_GOVERNING, folder: packageFolder.value };
    const srcW = createRepoPath("src/w.ts");
    assert(srcW.outcome === "ok");
    const ignoredByConfig = vi.fn<EslintPort["ignoredByConfig"]>().mockResolvedValue(fileChecked);

    const answer = await governingConfigIgnores({
      eslint: portOver(ignoredByConfig),
      governing: packageGoverning,
      target: { kind: "file", path: srcW.value },
    });

    expect({ answer, asked: ignoredByConfig.mock.calls }).toEqual({
      answer: "not-ignored",
      asked: [
        [
          {
            configFile: "/repo/packages/a/eslint.config.mjs",
            cwd: "/repo/packages/a",
            path: "src/w.ts",
          },
        ],
      ],
    });
  });

  it("is unanswered when the governing config itself fails to load", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const rootGoverning = { ...ROOT_GOVERNING, folder: repoRoot.value };
    const fixtureFile = createRepoPath(FIXTURE_FILE);
    assert(fixtureFile.outcome === "ok");

    const ignoredByConfig = vi.fn<EslintPort["ignoredByConfig"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "team-config-unloadable",
        detail: { kind: "parser-text", parser: "eslint", text: "Unexpected token ';'" },
      },
    });

    const ignores = governingConfigIgnores({
      eslint: portOver(ignoredByConfig),
      governing: rootGoverning,
      target: { kind: "file", path: fixtureFile.value },
    });

    await expect(ignores).resolves.toBe("unanswered");
  });
});

describe("cachedGoverningIgnores", () => {
  it("asks each governing config about each path once and reuses the answer", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageFolder = createAbsoluteRoot(PACKAGE_FOLDER);
    assert(packageFolder.outcome === "ok");
    const rootGoverning = { ...ROOT_GOVERNING, folder: repoRoot.value };
    const packageGoverning = { ...PACKAGE_GOVERNING, folder: packageFolder.value };
    const fixturesBad = createRepoPath("fixtures/bad");
    assert(fixturesBad.outcome === "ok");
    const ignoredByConfig = vi.fn<EslintPort["ignoredByConfig"]>().mockResolvedValue(FILE_IGNORED);
    const governingIgnoreOf = cachedGoverningIgnores({ eslint: portOver(ignoredByConfig) });
    const folder = { kind: "folder", path: fixturesBad.value } as const;

    await governingIgnoreOf({ governing: rootGoverning, target: folder });
    await governingIgnoreOf({ governing: packageGoverning, target: folder });
    await governingIgnoreOf({ governing: rootGoverning, target: folder });

    expect(ignoredByConfig.mock.calls).toEqual([
      [
        {
          configFile: "/repo/eslint.config.mjs",
          cwd: "/repo",
          path: "fixtures/bad/hone-folder-probe",
        },
      ],
      [
        {
          configFile: "/repo/packages/a/eslint.config.mjs",
          cwd: "/repo/packages/a",
          path: "fixtures/bad/hone-folder-probe",
        },
      ],
    ]);
  });

  it("asks nothing until a question comes", () => {
    const ignoredByConfig = vi.fn<EslintPort["ignoredByConfig"]>();

    cachedGoverningIgnores({ eslint: portOver(ignoredByConfig) });

    expect(ignoredByConfig.mock.calls).toEqual([]);
  });
});

describe("readBrokenConfigVerdict for a broken config whose folder the root config governs", () => {
  it("is ignored-by-governing-config when the root config ignores both the broken config's folder and the file", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const rootGoverning = { ...ROOT_GOVERNING, folder: repoRoot.value };
    const fixtureFile = createRepoPath(FIXTURE_FILE);
    assert(fixtureFile.outcome === "ok");
    const fixtures = createRepoPath("fixtures/bad");
    assert(fixtures.outcome === "ok");
    const folderConfigFiles = new Map<RepoPath, ConfigFileSearch>([[fixtures.value, ROOT_CONFIG]]);
    const governingIgnoreOf = vi.fn<GoverningIgnores>().mockResolvedValue("ignored");

    const verdict = await readBrokenConfigVerdict({
      lookup: createLookup({ folderConfigFiles, governingIgnoreOf, repoRoot: repoRoot.value }),
      brokenConfig: BROKEN_FIXTURE_CONFIG,
      file: fixtureFile.value,
    });

    expect({ verdict, asked: governingIgnoreOf.mock.calls }).toEqual({
      verdict: "ignored-by-governing-config",
      asked: [
        [{ governing: rootGoverning, target: { kind: "folder", path: "fixtures/bad" } }],
        [{ governing: rootGoverning, target: { kind: "file", path: "fixtures/bad/b.ts" } }],
      ],
    });
  });

  it("is not-ignored, asking nothing about the file, when the root config does not ignore the folder", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const rootGoverning = { ...ROOT_GOVERNING, folder: repoRoot.value };
    const fixtureFile = createRepoPath(FIXTURE_FILE);
    assert(fixtureFile.outcome === "ok");
    const fixtures = createRepoPath("fixtures/bad");
    assert(fixtures.outcome === "ok");
    const folderConfigFiles = new Map<RepoPath, ConfigFileSearch>([[fixtures.value, ROOT_CONFIG]]);
    const governingIgnoreOf = vi.fn<GoverningIgnores>().mockResolvedValue("not-ignored");

    const verdict = await readBrokenConfigVerdict({
      lookup: createLookup({ folderConfigFiles, governingIgnoreOf, repoRoot: repoRoot.value }),
      brokenConfig: BROKEN_FIXTURE_CONFIG,
      file: fixtureFile.value,
    });

    expect({ verdict, asked: governingIgnoreOf.mock.calls }).toEqual({
      verdict: "not-ignored",
      asked: [[{ governing: rootGoverning, target: { kind: "folder", path: "fixtures/bad" } }]],
    });
  });

  it("is not-ignored when the root config ignores the folder's probe but not the file itself", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fixtureFile = createRepoPath(FIXTURE_FILE);
    assert(fixtureFile.outcome === "ok");
    const fixtures = createRepoPath("fixtures/bad");
    assert(fixtures.outcome === "ok");
    const folderConfigFiles = new Map<RepoPath, ConfigFileSearch>([[fixtures.value, ROOT_CONFIG]]);
    const governingIgnoreOf = vi
      .fn<GoverningIgnores>()
      .mockResolvedValueOnce("ignored")
      .mockResolvedValueOnce("not-ignored");

    const verdict = await readBrokenConfigVerdict({
      lookup: createLookup({ folderConfigFiles, governingIgnoreOf, repoRoot: repoRoot.value }),
      brokenConfig: BROKEN_FIXTURE_CONFIG,
      file: fixtureFile.value,
    });

    expect(verdict).toBe("not-ignored");
  });
});

describe("readBrokenConfigVerdict for a broken config below an intermediate config", () => {
  it("asks the intermediate config with paths relative to its own folder and stops when it ignores both", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageFolder = createAbsoluteRoot(PACKAGE_FOLDER);
    assert(packageFolder.outcome === "ok");
    const packageGoverning = { ...PACKAGE_GOVERNING, folder: packageFolder.value };
    const packageFixtureFile = createRepoPath(PACKAGE_FIXTURE_FILE);
    assert(packageFixtureFile.outcome === "ok");
    const folders = { fixtures: "packages/a/fixtures/bad", packageA: "packages/a" };
    assert(areRepoPaths(folders));
    const { fixtures, packageA } = folders;
    const folderConfigFiles = new Map<RepoPath, ConfigFileSearch>([
      [fixtures, PACKAGE_CONFIG],
      [packageA, ROOT_CONFIG],
    ]);
    const governingIgnoreOf = vi.fn<GoverningIgnores>().mockResolvedValue("ignored");

    const verdict = await readBrokenConfigVerdict({
      lookup: createLookup({ folderConfigFiles, governingIgnoreOf, repoRoot: repoRoot.value }),
      brokenConfig: BROKEN_PACKAGE_FIXTURE_CONFIG,
      file: packageFixtureFile.value,
    });

    expect({ verdict, asked: governingIgnoreOf.mock.calls }).toEqual({
      verdict: "ignored-by-governing-config",
      asked: [
        [{ governing: packageGoverning, target: { kind: "folder", path: "fixtures/bad" } }],
        [{ governing: packageGoverning, target: { kind: "file", path: "fixtures/bad/p.ts" } }],
      ],
    });
  });

  it("asks the root config about the intermediate config's folder when the intermediate config does not ignore the broken one's", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageFolder = createAbsoluteRoot(PACKAGE_FOLDER);
    assert(packageFolder.outcome === "ok");
    const rootGoverning = { ...ROOT_GOVERNING, folder: repoRoot.value };
    const packageGoverning = { ...PACKAGE_GOVERNING, folder: packageFolder.value };
    const packageFixtureFile = createRepoPath(PACKAGE_FIXTURE_FILE);
    assert(packageFixtureFile.outcome === "ok");
    const folders = { fixtures: "packages/a/fixtures/bad", packageA: "packages/a" };
    assert(areRepoPaths(folders));
    const { fixtures, packageA } = folders;
    const folderConfigFiles = new Map<RepoPath, ConfigFileSearch>([
      [fixtures, PACKAGE_CONFIG],
      [packageA, ROOT_CONFIG],
    ]);
    const governingIgnoreOf = vi
      .fn<GoverningIgnores>()
      .mockResolvedValueOnce("not-ignored")
      .mockResolvedValueOnce("ignored")
      .mockResolvedValueOnce("ignored");

    const verdict = await readBrokenConfigVerdict({
      lookup: createLookup({ folderConfigFiles, governingIgnoreOf, repoRoot: repoRoot.value }),
      brokenConfig: BROKEN_PACKAGE_FIXTURE_CONFIG,
      file: packageFixtureFile.value,
    });

    expect({ verdict, asked: governingIgnoreOf.mock.calls }).toEqual({
      verdict: "ignored-by-governing-config",
      asked: [
        [{ governing: packageGoverning, target: { kind: "folder", path: "fixtures/bad" } }],
        [{ governing: rootGoverning, target: { kind: "folder", path: "packages/a" } }],
        [
          {
            governing: rootGoverning,
            target: { kind: "file", path: "packages/a/fixtures/bad/p.ts" },
          },
        ],
      ],
    });
  });
});

describe("readBrokenConfigVerdict for a broken config below an intermediate config that itself fails to load", () => {
  it("reads past the intermediate config to the config governing its folder", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageFixtureFile = createRepoPath(PACKAGE_FIXTURE_FILE);
    assert(packageFixtureFile.outcome === "ok");
    const folders = { fixtures: "packages/a/fixtures/bad", packageA: "packages/a" };
    assert(areRepoPaths(folders));
    const { fixtures, packageA } = folders;
    const folderConfigFiles = new Map<RepoPath, ConfigFileSearch>([
      [fixtures, PACKAGE_CONFIG],
      [packageA, ROOT_CONFIG],
    ]);
    const governingIgnoreOf = vi
      .fn<GoverningIgnores>()
      .mockResolvedValueOnce("unanswered")
      .mockResolvedValueOnce("ignored")
      .mockResolvedValueOnce("ignored");

    const verdict = await readBrokenConfigVerdict({
      lookup: createLookup({
        folderConfigFiles,
        governingIgnoreOf,
        repoRoot: repoRoot.value,
      }),
      brokenConfig: BROKEN_PACKAGE_FIXTURE_CONFIG,
      file: packageFixtureFile.value,
    });

    expect(verdict).toBe("ignored-by-governing-config");
  });

  it("is not-ignored when neither the intermediate nor the root config ignores the folder", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageFixtureFile = createRepoPath(PACKAGE_FIXTURE_FILE);
    assert(packageFixtureFile.outcome === "ok");
    const folders = { fixtures: "packages/a/fixtures/bad", packageA: "packages/a" };
    assert(areRepoPaths(folders));
    const { fixtures, packageA } = folders;
    const folderConfigFiles = new Map<RepoPath, ConfigFileSearch>([
      [fixtures, PACKAGE_CONFIG],
      [packageA, ROOT_CONFIG],
    ]);
    const governingIgnoreOf = vi
      .fn<GoverningIgnores>()
      .mockResolvedValueOnce("unanswered")
      .mockResolvedValueOnce("not-ignored");

    const verdict = await readBrokenConfigVerdict({
      lookup: createLookup({
        folderConfigFiles,
        governingIgnoreOf,
        repoRoot: repoRoot.value,
      }),
      brokenConfig: BROKEN_PACKAGE_FIXTURE_CONFIG,
      file: packageFixtureFile.value,
    });

    expect(verdict).toBe("not-ignored");
  });
});

describe("readBrokenConfigVerdict where no config governs above the broken one", () => {
  it("asks nothing when the broken config is the repository root's", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const governingIgnoreOf = vi.fn<GoverningIgnores>();

    const verdict = await readBrokenConfigVerdict({
      lookup: createLookup({
        folderConfigFiles: new Map(),
        governingIgnoreOf,
        repoRoot: repoRoot.value,
      }),
      brokenConfig: "/repo/eslint.config.mjs",
      file: srcA.value,
    });

    expect({
      verdict,
      asked: governingIgnoreOf.mock.calls,
    }).toEqual({
      verdict: "not-ignored",
      asked: [],
    });
  });

  it("never asks a config above the repository root", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fixtureFile = createRepoPath(FIXTURE_FILE);
    assert(fixtureFile.outcome === "ok");
    const fixtures = createRepoPath("fixtures/bad");
    assert(fixtures.outcome === "ok");
    const folderConfigFiles = new Map<RepoPath, ConfigFileSearch>([
      [fixtures.value, { kind: "found", path: "/eslint.config.mjs" }],
    ]);
    const governingIgnoreOf = vi.fn<GoverningIgnores>();

    const verdict = await readBrokenConfigVerdict({
      lookup: createLookup({
        folderConfigFiles,
        governingIgnoreOf,
        repoRoot: repoRoot.value,
      }),
      brokenConfig: BROKEN_FIXTURE_CONFIG,
      file: fixtureFile.value,
    });

    expect({ verdict, asked: governingIgnoreOf.mock.calls }).toEqual({
      verdict: "not-ignored",
      asked: [],
    });
  });

  it("never asks the broken config itself, as a lookup on one fixed config returns", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fixtureFile = createRepoPath(FIXTURE_FILE);
    assert(fixtureFile.outcome === "ok");
    const fixtures = createRepoPath("fixtures/bad");
    assert(fixtures.outcome === "ok");
    const folderConfigFiles = new Map<RepoPath, ConfigFileSearch>([
      [fixtures.value, { kind: "found", path: BROKEN_FIXTURE_CONFIG }],
    ]);
    const governingIgnoreOf = vi.fn<GoverningIgnores>();

    const verdict = await readBrokenConfigVerdict({
      lookup: createLookup({
        folderConfigFiles,
        governingIgnoreOf,
        repoRoot: repoRoot.value,
      }),
      brokenConfig: BROKEN_FIXTURE_CONFIG,
      file: fixtureFile.value,
    });

    expect({ verdict, asked: governingIgnoreOf.mock.calls }).toEqual({
      verdict: "not-ignored",
      asked: [],
    });
  });

  it("is not-ignored when no config governs the broken config's folder", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fixtureFile = createRepoPath(FIXTURE_FILE);
    assert(fixtureFile.outcome === "ok");
    const fixtures = createRepoPath("fixtures/bad");
    assert(fixtures.outcome === "ok");
    const folderConfigFiles = new Map<RepoPath, ConfigFileSearch>([
      [fixtures.value, { kind: "none" }],
    ]);
    const governingIgnoreOf = vi.fn<GoverningIgnores>();

    const verdict = await readBrokenConfigVerdict({
      lookup: createLookup({
        folderConfigFiles,
        governingIgnoreOf,
        repoRoot: repoRoot.value,
      }),
      brokenConfig: BROKEN_FIXTURE_CONFIG,
      file: fixtureFile.value,
    });

    expect({ verdict, asked: governingIgnoreOf.mock.calls }).toEqual({
      verdict: "not-ignored",
      asked: [],
    });
  });
});

describe("readConfigFilesAbove", () => {
  it("asks once for every folder from each broken config's up to the repository root, naming a shared folder once", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageA = createRepoPath("packages/a");
    assert(packageA.outcome === "ok");
    const configFiles = new Map<RepoPath, ConfigFileSearch>([[packageA.value, ROOT_CONFIG]]);
    const readConfigFiles = vi
      .fn<QueryInstance["readConfigFiles"]>()
      .mockResolvedValue(configFiles);

    const folderConfigFiles = await readConfigFilesAbove({
      query: { readConfigFiles },
      path: PATH,
      repoRoot: repoRoot.value,
      brokenConfigs: [BROKEN_PACKAGE_FIXTURE_CONFIG, "/repo/packages/b/eslint.config.mjs"],
    });

    expect(folderConfigFiles).toBe(configFiles);
    expect(readConfigFiles.mock.calls).toEqual([
      [
        {
          folders: [
            "packages/a/fixtures/bad",
            "packages/a/fixtures",
            "packages/a",
            "packages",
            "packages/b",
          ],
        },
      ],
    ]);
  });

  it("asks ESLint nothing for a config at the repository root, above it or on another drive", async () => {
    const repoRoot = createAbsoluteRoot("C:\\work\\repo");
    assert(repoRoot.outcome === "ok");
    const readConfigFiles = vi.fn<QueryInstance["readConfigFiles"]>();

    const folderConfigFiles = await readConfigFilesAbove({
      query: { readConfigFiles },
      path: createPathPort({ flavour: "windows", workingDirectory: () => "C:\\work\\repo" }),
      repoRoot: repoRoot.value,
      brokenConfigs: [
        "C:\\work\\repo\\eslint.config.mjs",
        "C:\\work\\eslint.config.mjs",
        "D:\\eslint.config.mjs",
      ],
    });

    expect(folderConfigFiles.size).toBe(0);
    expect(readConfigFiles).not.toHaveBeenCalled();
  });
});
