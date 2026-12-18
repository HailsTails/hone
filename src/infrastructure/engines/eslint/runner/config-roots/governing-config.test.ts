import { assert, describe, expect, it, type Mock, vi } from "vitest";

import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import type {
  ConfigFileSearch,
  EslintPort,
  IgnoredState,
  QueryInstance,
} from "../toolchain/eslint-instance.ts";
import type { EslintMajorBoundary } from "../toolchain/eslint-major-boundary.ts";
import {
  brokenConfigVerdict,
  cachedGoverningIgnores,
  type GoverningIgnores,
  type GoverningLookup,
  governingConfigIgnores,
  type GoverningConfig,
} from "./governing-config.ts";

const SILENT_BOUNDARY: EslintMajorBoundary = {
  nearestLookup: { flags: [] },
  reportDataOf: () => undefined,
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

const teamQuery = (configFileOf: Mock<QueryInstance["configFileOf"]>) => ({
  ignoredState: vi.fn<QueryInstance["ignoredState"]>(),
  ruleState: vi.fn<QueryInstance["ruleState"]>(),
  configFileOf,
});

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
  readonly query: QueryInstance;
  readonly governingIgnoreOf: GoverningIgnores;
  readonly repoRoot: AbsolutePath;
}): GoverningLookup => ({
  ...request,
  path: PATH,
});

const createFixtureTeam = (config: ConfigFileSearch) =>
  teamQuery(
    vi
      .fn<QueryInstance["configFileOf"]>()
      .mockResolvedValueOnce(config)
      .mockResolvedValue({ kind: "unknown" }),
  );

const createPackageFixtureTeam = () =>
  teamQuery(
    vi
      .fn<QueryInstance["configFileOf"]>()
      .mockResolvedValueOnce(PACKAGE_CONFIG)
      .mockResolvedValueOnce(ROOT_CONFIG)
      .mockResolvedValue({ kind: "unknown" }),
  );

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
    const configUnloadable: Result<IgnoredState, RunnerFailure> = {
      outcome: "failed",
      error: { kind: "team-config-unloadable", detail: "Unexpected token ';'" },
    };
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const rootGoverning = { ...ROOT_GOVERNING, folder: repoRoot.value };
    const fixtureFile = createRepoPath(FIXTURE_FILE);
    assert(fixtureFile.outcome === "ok");

    const ignores = governingConfigIgnores({
      eslint: portOver(vi.fn<EslintPort["ignoredByConfig"]>().mockResolvedValue(configUnloadable)),
      governing: rootGoverning,
      target: { kind: "file", path: fixtureFile.value },
    });

    await expect(ignores).resolves.toBe("unanswered");
  });
});

describe("cachedGoverningIgnores", () => {
  it("asks each governing config about each path once and reuses the answer", async () => {
    const roots = everyOk({
      entries: [REPO_ROOT, PACKAGE_FOLDER] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, packageFolder] = roots.value;
    const rootGoverning = { ...ROOT_GOVERNING, folder: repoRoot };
    const packageGoverning = { ...PACKAGE_GOVERNING, folder: packageFolder };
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

describe("brokenConfigVerdict for a broken config whose folder the root config governs", () => {
  it("is ignored-by-governing-config when the root config ignores both the broken config's folder and the file", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const rootGoverning = { ...ROOT_GOVERNING, folder: repoRoot.value };
    const fixtureFile = createRepoPath(FIXTURE_FILE);
    assert(fixtureFile.outcome === "ok");
    const governingIgnoreOf = vi.fn<GoverningIgnores>().mockResolvedValue("ignored");
    const query = createFixtureTeam(ROOT_CONFIG);

    const verdict = await brokenConfigVerdict({
      lookup: createLookup({ query, governingIgnoreOf, repoRoot: repoRoot.value }),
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
    expect(query.configFileOf.mock.calls).toEqual([[{ file: "fixtures/bad" }]]);
  });

  it("is not-ignored, asking nothing about the file, when the root config does not ignore the folder", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const rootGoverning = { ...ROOT_GOVERNING, folder: repoRoot.value };
    const fixtureFile = createRepoPath(FIXTURE_FILE);
    assert(fixtureFile.outcome === "ok");
    const governingIgnoreOf = vi.fn<GoverningIgnores>().mockResolvedValue("not-ignored");
    const query = createFixtureTeam(ROOT_CONFIG);

    const verdict = await brokenConfigVerdict({
      lookup: createLookup({ query, governingIgnoreOf, repoRoot: repoRoot.value }),
      brokenConfig: BROKEN_FIXTURE_CONFIG,
      file: fixtureFile.value,
    });

    expect({ verdict, asked: governingIgnoreOf.mock.calls }).toEqual({
      verdict: "not-ignored",
      asked: [[{ governing: rootGoverning, target: { kind: "folder", path: "fixtures/bad" } }]],
    });
    expect(query.configFileOf.mock.calls).toEqual([[{ file: "fixtures/bad" }]]);
  });

  it("is not-ignored when the root config ignores the folder's probe but not the file itself", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fixtureFile = createRepoPath(FIXTURE_FILE);
    assert(fixtureFile.outcome === "ok");
    const governingIgnoreOf = vi
      .fn<GoverningIgnores>()
      .mockResolvedValueOnce("ignored")
      .mockResolvedValueOnce("not-ignored");
    const query = createFixtureTeam(ROOT_CONFIG);

    const verdict = await brokenConfigVerdict({
      lookup: createLookup({ query, governingIgnoreOf, repoRoot: repoRoot.value }),
      brokenConfig: BROKEN_FIXTURE_CONFIG,
      file: fixtureFile.value,
    });

    expect(verdict).toBe("not-ignored");
    expect(query.configFileOf.mock.calls).toEqual([[{ file: "fixtures/bad" }]]);
  });
});

describe("brokenConfigVerdict for a broken config below an intermediate config", () => {
  it("asks the intermediate config with paths relative to its own folder and stops when it ignores both", async () => {
    const roots = everyOk({
      entries: [REPO_ROOT, PACKAGE_FOLDER] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, packageFolder] = roots.value;
    const packageGoverning = { ...PACKAGE_GOVERNING, folder: packageFolder };
    const packageFixtureFile = createRepoPath(PACKAGE_FIXTURE_FILE);
    assert(packageFixtureFile.outcome === "ok");
    const governingIgnoreOf = vi.fn<GoverningIgnores>().mockResolvedValue("ignored");
    const query = createPackageFixtureTeam();

    const verdict = await brokenConfigVerdict({
      lookup: createLookup({ query, governingIgnoreOf, repoRoot }),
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
    expect(query.configFileOf.mock.calls).toEqual([[{ file: "packages/a/fixtures/bad" }]]);
  });

  it("asks the root config about the intermediate config's folder when the intermediate config does not ignore the broken one's", async () => {
    const roots = everyOk({
      entries: [REPO_ROOT, PACKAGE_FOLDER] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, packageFolder] = roots.value;
    const rootGoverning = { ...ROOT_GOVERNING, folder: repoRoot };
    const packageGoverning = { ...PACKAGE_GOVERNING, folder: packageFolder };
    const packageFixtureFile = createRepoPath(PACKAGE_FIXTURE_FILE);
    assert(packageFixtureFile.outcome === "ok");
    const governingIgnoreOf = vi
      .fn<GoverningIgnores>()
      .mockResolvedValueOnce("not-ignored")
      .mockResolvedValueOnce("ignored")
      .mockResolvedValueOnce("ignored");
    const query = createPackageFixtureTeam();

    const verdict = await brokenConfigVerdict({
      lookup: createLookup({ query, governingIgnoreOf, repoRoot }),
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
    expect(query.configFileOf.mock.calls).toEqual([
      [{ file: "packages/a/fixtures/bad" }],
      [{ file: "packages/a" }],
    ]);
  });
});

describe("brokenConfigVerdict for a broken config below an intermediate config that itself fails to load", () => {
  it("reads past the intermediate config to the config governing its folder", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageFixtureFile = createRepoPath(PACKAGE_FIXTURE_FILE);
    assert(packageFixtureFile.outcome === "ok");
    const governingIgnoreOf = vi
      .fn<GoverningIgnores>()
      .mockResolvedValueOnce("unanswered")
      .mockResolvedValueOnce("ignored")
      .mockResolvedValueOnce("ignored");
    const query = createPackageFixtureTeam();

    const verdict = await brokenConfigVerdict({
      lookup: createLookup({
        query,
        governingIgnoreOf,
        repoRoot: repoRoot.value,
      }),
      brokenConfig: BROKEN_PACKAGE_FIXTURE_CONFIG,
      file: packageFixtureFile.value,
    });

    expect(verdict).toBe("ignored-by-governing-config");
    expect(query.configFileOf.mock.calls).toEqual([
      [{ file: "packages/a/fixtures/bad" }],
      [{ file: "packages/a" }],
    ]);
  });

  it("is not-ignored when neither the intermediate nor the root config ignores the folder", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const packageFixtureFile = createRepoPath(PACKAGE_FIXTURE_FILE);
    assert(packageFixtureFile.outcome === "ok");
    const governingIgnoreOf = vi
      .fn<GoverningIgnores>()
      .mockResolvedValueOnce("unanswered")
      .mockResolvedValueOnce("not-ignored");
    const query = createPackageFixtureTeam();

    const verdict = await brokenConfigVerdict({
      lookup: createLookup({
        query,
        governingIgnoreOf,
        repoRoot: repoRoot.value,
      }),
      brokenConfig: BROKEN_PACKAGE_FIXTURE_CONFIG,
      file: packageFixtureFile.value,
    });

    expect(verdict).toBe("not-ignored");
    expect(query.configFileOf.mock.calls).toEqual([
      [{ file: "packages/a/fixtures/bad" }],
      [{ file: "packages/a" }],
    ]);
  });
});

describe("brokenConfigVerdict where no config governs above the broken one", () => {
  it("asks nothing when the broken config is the repository root's", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const query = teamQuery(vi.fn<QueryInstance["configFileOf"]>());
    const governingIgnoreOf = vi.fn<GoverningIgnores>();

    const verdict = await brokenConfigVerdict({
      lookup: createLookup({ query, governingIgnoreOf, repoRoot: repoRoot.value }),
      brokenConfig: "/repo/eslint.config.mjs",
      file: srcA.value,
    });

    expect({
      verdict,
      lookups: query.configFileOf.mock.calls,
      asked: governingIgnoreOf.mock.calls,
    }).toEqual({
      verdict: "not-ignored",
      lookups: [],
      asked: [],
    });
  });

  it("never asks a config above the repository root", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fixtureFile = createRepoPath(FIXTURE_FILE);
    assert(fixtureFile.outcome === "ok");
    const governingIgnoreOf = vi.fn<GoverningIgnores>();
    const query = createFixtureTeam({ kind: "found", path: "/eslint.config.mjs" });

    const verdict = await brokenConfigVerdict({
      lookup: createLookup({
        query,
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
    expect(query.configFileOf.mock.calls).toEqual([[{ file: "fixtures/bad" }]]);
  });

  it("never asks the broken config itself, as a lookup on one fixed config returns", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fixtureFile = createRepoPath(FIXTURE_FILE);
    assert(fixtureFile.outcome === "ok");
    const governingIgnoreOf = vi.fn<GoverningIgnores>();
    const query = createFixtureTeam({ kind: "found", path: BROKEN_FIXTURE_CONFIG });

    const verdict = await brokenConfigVerdict({
      lookup: createLookup({
        query,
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
    expect(query.configFileOf.mock.calls).toEqual([[{ file: "fixtures/bad" }]]);
  });

  it("is not-ignored when no config governs the broken config's folder", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fixtureFile = createRepoPath(FIXTURE_FILE);
    assert(fixtureFile.outcome === "ok");
    const governingIgnoreOf = vi.fn<GoverningIgnores>();
    const query = createFixtureTeam({ kind: "none" });

    const verdict = await brokenConfigVerdict({
      lookup: createLookup({
        query,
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
    expect(query.configFileOf.mock.calls).toEqual([[{ file: "fixtures/bad" }]]);
  });
});
