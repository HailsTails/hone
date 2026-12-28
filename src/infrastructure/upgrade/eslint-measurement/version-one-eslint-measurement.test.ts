import { assert, describe, expect, it, vi } from "vitest";

import type {
  NamedEngineRun,
  NamedEngineRunRequest,
} from "../../../application/ports/engine/engine-run.ts";
import type { CheckedVersionOneProjection } from "../../../application/ports/upgrade/version-one-measurement.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../../domain/rule-set/edition-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { CheckBinding, LintCheckBinding } from "../../../domain/runner/check-binding.ts";
import type { RunNamedConfiguration } from "../../engines/protocol/checks/load-named-configuration-run.ts";
import { createVersionOneEslintMeasurement } from "./version-one-eslint-measurement.ts";

const ESLINT_BINDING = {
  address: "loop-keyword#loops",
  ruleSet: TOOL_RULE_SET,
  engine: "eslint",
  anchor: { kind: "file" },
  pieceRoot: "/install/eslint/loop-keyword/loops",
  settings: {},
  settingValues: {},
  checkOptions: { kind: "piece" },
} satisfies Omit<LintCheckBinding, "edition">;

const WALKER_BINDING = {
  address: "held-value#named-check",
  ruleSet: TOOL_RULE_SET,
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/held-value/named-check",
  settings: { module: "named-check.ts" },
  settingValues: {},
} satisfies Omit<CheckBinding, "edition">;

const REPO_ROOT = "/repo";

const INSTALL_ROOT = "/install";

const createRun = (request: {
  readonly edition: Edition;
  readonly source: RepoPath;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
}): NamedEngineRunRequest => ({
  repoRoot: request.repoRoot,
  installRoot: request.installRoot,
  trackedPaths: [request.source],
  uncheckedPaths: [],
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
  layers: [],
  generated: [],
  fixtures: [],
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
  judged: [
    { binding: { ...ESLINT_BINDING, edition: request.edition }, files: [request.source] },
    { binding: { ...WALKER_BINDING, edition: request.edition }, files: [request.source] },
  ],
});

const createProjection = (paths: {
  readonly projectionFile: RepoPath;
  readonly packageProjection: RepoPath;
}): CheckedVersionOneProjection => ({
  settingsFile: "disciplines.json",
  projectionFile: paths.projectionFile,
  packageFiles: [paths.packageProjection],
  rules: new Map([["loop-keyword#loops", "hone/no-loops"]]),
});

const createEslintRun = (paths: {
  readonly projectionFile: RepoPath;
  readonly source: RepoPath;
}): NamedEngineRun => ({
  engine: "eslint",
  coverableKinds: ["config-override", "inline-disable"],
  projection: "current-with-file",
  projectionFile: paths.projectionFile,
  coverage: { kind: "scoped", candidateFiles: [paths.source], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
  hits: [],
  nativeExceptions: [],
  measured: [],
});

describe("createVersionOneEslintMeasurement", () => {
  it("runs ESLint's bindings under the version 1 projection's names and gives back the measurement", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const packageProjection = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(packageProjection.outcome === "ok");
    const unappliedSlice = createRepoPath("packages/b");
    assert(unappliedSlice.outcome === "ok");
    const paths = {
      source: source.value,
      projectionFile: projectionFile.value,
      packageProjection: packageProjection.value,
      unappliedSlice: unappliedSlice.value,
    };
    const run = createRun({
      edition: firstEdition.value,
      source: paths.source,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
    });
    const eslintRun = createEslintRun(paths);
    const eslintBinding: CheckBinding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const runNamedConfiguration = vi.fn<RunNamedConfiguration>().mockResolvedValue({
      outcome: "ok",
      value: { report: eslintRun, unappliedSlices: [paths.unappliedSlice] },
    });
    const measure = createVersionOneEslintMeasurement({
      loadNamedConfigurationRun: async () => ({ outcome: "ok", value: runNamedConfiguration }),
    });

    const measured = await measure({ run, projection: createProjection(paths) });

    expect({ measured, calls: runNamedConfiguration.mock.calls }).toStrictEqual({
      measured: {
        outcome: "ok",
        value: { report: eslintRun, unappliedSlices: ["packages/b"] },
      },
      calls: [
        [
          {
            run: { ...run, judged: [{ binding: eslintBinding, files: ["src/a.ts"] }] },
            names: {
              settingsFile: "disciplines.json",
              configuration: "disciplines.eslint.mjs",
              ruleIds: new Map([["loop-keyword#loops", "hone/no-loops"]]),
              packageFiles: ["packages/a/disciplines.eslint.mjs"],
            },
          },
        ],
      ],
    });
  });

  it("gives back the ESLint runner's load failure", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const packageProjection = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(packageProjection.outcome === "ok");
    const unappliedSlice = createRepoPath("packages/b");
    assert(unappliedSlice.outcome === "ok");
    const paths = {
      source: source.value,
      projectionFile: projectionFile.value,
      packageProjection: packageProjection.value,
      unappliedSlice: unappliedSlice.value,
    };
    const run = createRun({
      edition: firstEdition.value,
      source: paths.source,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
    });
    const measure = createVersionOneEslintMeasurement({
      loadNamedConfigurationRun: async () => ({
        outcome: "failed",
        error: {
          kind: "engine-invalid",
          engine: "eslint",
          fault: {
            kind: "module-unloadable",
            path: "/install/runner.ts",
            detail: "no runner module",
          },
        },
      }),
    });

    const measured = await measure({ run, projection: createProjection(paths) });

    expect(measured).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "engine-invalid",
        engine: "eslint",
        fault: {
          kind: "module-unloadable",
          path: "/install/runner.ts",
          detail: "no runner module",
        },
      },
    });
  });

  it("loads the ESLint runner once for every measurement it makes", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const packageProjection = createRepoPath("packages/a/disciplines.eslint.mjs");
    assert(packageProjection.outcome === "ok");
    const unappliedSlice = createRepoPath("packages/b");
    assert(unappliedSlice.outcome === "ok");
    const paths = {
      source: source.value,
      projectionFile: projectionFile.value,
      packageProjection: packageProjection.value,
      unappliedSlice: unappliedSlice.value,
    };
    const run = createRun({
      edition: firstEdition.value,
      source: paths.source,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
    });
    const projection = createProjection(paths);
    const eslintRun = createEslintRun(paths);
    const runNamedConfiguration = vi.fn<RunNamedConfiguration>().mockResolvedValue({
      outcome: "ok",
      value: { report: eslintRun, unappliedSlices: [] },
    });
    const loadNamedConfigurationRun = vi
      .fn<() => Promise<{ readonly outcome: "ok"; readonly value: RunNamedConfiguration }>>()
      .mockResolvedValue({ outcome: "ok", value: runNamedConfiguration });
    const measure = createVersionOneEslintMeasurement({ loadNamedConfigurationRun });
    await measure({ run, projection });

    const measured = await measure({ run, projection });

    expect({
      measured,
      loads: loadNamedConfigurationRun.mock.calls.length,
      runs: runNamedConfiguration.mock.calls.length,
    }).toStrictEqual({
      measured: { outcome: "ok", value: { report: eslintRun, unappliedSlices: [] } },
      loads: 1,
      runs: 2,
    });
  });
});
