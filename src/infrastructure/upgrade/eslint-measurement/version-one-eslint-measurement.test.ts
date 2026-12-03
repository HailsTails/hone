import { describe, expect, it, vi } from "vitest";

import type { NamedEngineRunRequest } from "../../../application/ports/engine/engine-run.ts";
import type { CheckedVersionOneProjection } from "../../../application/ports/upgrade/version-one-measurement.ts";
import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { editionOf } from "../../../domain/rule-set/edition-of.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type { ProjectedRun } from "../../engines/eslint/runner/checks-runner/checks-runner.ts";
import { createVersionOneEslintMeasurement } from "./version-one-eslint-measurement.ts";

describe("createVersionOneEslintMeasurement", () => {
  it("runs ESLint's bindings under the version 1 projection's names and reports the run with its unapplied slices", async () => {
    const source = repoPathOf("src/a.ts");
    const eslintBinding: CheckBinding = {
      address: "loop-keyword#loops",
      ruleSet: TOOL_RULE_SET,
      engine: "eslint",
      anchor: { kind: "file" },
      pieceRoot: "/install/eslint/loop-keyword/loops",
      settings: {},
      checkSettings: {},
      edition: editionOf("1"),
      checkOptions: { kind: "none" },
    };
    const walkerBinding: CheckBinding = {
      address: "held-value#named-check",
      ruleSet: TOOL_RULE_SET,
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/held-value/named-check",
      settings: { module: "named-check.ts" },
      checkSettings: {},
      edition: editionOf("1"),
    };
    const run: NamedEngineRunRequest = {
      repoRoot: absoluteRootOf("/repo"),
      installRoot: absoluteRootOf("/install"),
      files: [source],
      trackedPaths: [source],
      answered: [],
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: { suffixes: ["test"], folders: [] },
      bindings: [eslintBinding, walkerBinding],
    };
    const projection: CheckedVersionOneProjection = {
      settingsFile: "disciplines.json",
      projectionFile: repoPathOf("disciplines.eslint.mjs"),
      packageFiles: [repoPathOf("packages/a/disciplines.eslint.mjs")],
      rules: new Map([["loop-keyword#loops", "hone/no-loops"]]),
    };
    const projectedRun = vi.fn<ProjectedRun>().mockResolvedValue({
      outcome: "ok",
      value: {
        report: {
          hits: [],
          nativeExceptions: [],
          measured: [],
          inapplicable: [],
          projection: "current",
          projectionFile: repoPathOf("disciplines.eslint.mjs"),
          slices: [],
          nestedConfigurations: [],
          unprojectedFolders: [],
          misnamedRuleIds: [],
        },
        unappliedSlices: [repoPathOf("packages/b")],
      },
    });
    const measure = createVersionOneEslintMeasurement({
      projectedRunOf: async () => ({ outcome: "ok", value: projectedRun }),
    });

    const measured = await measure({ run, projection });

    expect(measured).toStrictEqual({
      outcome: "ok",
      value: {
        report: {
          hits: [],
          nativeExceptions: [],
          measured: [],
          projection: "current-with-file",
          projectionFile: "disciplines.eslint.mjs",
          slices: [],
          nestedConfigurations: [],
          unprojectedFolders: [],
          misnamedRuleIds: [],
          mechanism: "eslint",
          coverableKinds: ["config-override", "inline-disable"],
          coverage: { kind: "scoped", candidateFiles: ["src/a.ts"], inapplicable: [] },
          comparedOutputs: [],
        },
        unappliedSlices: ["packages/b"],
      },
    });
    expect(projectedRun).toHaveBeenCalledExactlyOnceWith({
      run: { ...run, bindings: [eslintBinding] },
      names: {
        settingsFile: "disciplines.json",
        configuration: "disciplines.eslint.mjs",
        ruleIds: new Map([["loop-keyword#loops", "hone/no-loops"]]),
        packageFiles: ["packages/a/disciplines.eslint.mjs"],
      },
      projectionStatusOf: expect.any(Function),
    });
  });

  it("fails as ESLint's runner when the projected run cannot be loaded", async () => {
    const measure = createVersionOneEslintMeasurement({
      projectedRunOf: async () => ({
        outcome: "failed",
        error: { kind: "tool-failed", detail: "ESLint is not installed" },
      }),
    });

    const measured = await measure({
      run: {
        repoRoot: absoluteRootOf("/repo"),
        installRoot: absoluteRootOf("/install"),
        files: [],
        trackedPaths: [],
        answered: [],
        declaredConfigRoots: [],
        declaredConfigLookup: undefined,
        testFiles: { suffixes: ["test"], folders: [] },
        bindings: [],
      },
      projection: {
        settingsFile: "disciplines.json",
        projectionFile: repoPathOf("disciplines.eslint.mjs"),
        packageFiles: [],
        rules: new Map(),
      },
    });

    expect(measured).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "eslint",
        failure: { kind: "tool-failed", detail: "ESLint is not installed" },
      },
    });
  });

  it("fails as ESLint's runner when the run fails", async () => {
    const measure = createVersionOneEslintMeasurement({
      projectedRunOf: async () => ({
        outcome: "ok",
        value: vi.fn<ProjectedRun>().mockResolvedValue({
          outcome: "failed",
          error: { kind: "team-config-unloadable", detail: "broken" },
        }),
      }),
    });

    const measured = await measure({
      run: {
        repoRoot: absoluteRootOf("/repo"),
        installRoot: absoluteRootOf("/install"),
        files: [],
        trackedPaths: [],
        answered: [],
        declaredConfigRoots: [],
        declaredConfigLookup: undefined,
        testFiles: { suffixes: ["test"], folders: [] },
        bindings: [],
      },
      projection: {
        settingsFile: "disciplines.json",
        projectionFile: repoPathOf("disciplines.eslint.mjs"),
        packageFiles: [],
        rules: new Map(),
      },
    });

    expect(measured).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "eslint",
        failure: { kind: "team-config-unloadable", detail: "broken" },
      },
    });
  });
});
