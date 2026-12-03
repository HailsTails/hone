import { describe, expect, it, vi } from "vitest";

import type { NamedEngineRunRequest } from "../../../application/ports/engine/engine-run.ts";
import type { CheckedVersionOneProjection } from "../../../application/ports/upgrade/version-one-measurement.ts";
import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { editionOf } from "../../../domain/rule-set/edition-of.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type { ProjectedRun } from "../../engines/eslint/runner/checks-runner/checks-runner.ts";
import type { NamedChecksRunReport } from "../../engines/protocol/checks/checks-runner-types.ts";
import { createVersionOneEslintMeasurement } from "./version-one-eslint-measurement.ts";

const ESLINT_BINDING: CheckBinding = {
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

const WALKER_BINDING: CheckBinding = {
  address: "held-value#named-check",
  ruleSet: TOOL_RULE_SET,
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/held-value/named-check",
  settings: { module: "named-check.ts" },
  checkSettings: {},
  edition: editionOf("1"),
};

const PROJECTION: CheckedVersionOneProjection = {
  settingsFile: "disciplines.json",
  projectionFile: repoPathOf("disciplines.eslint.mjs"),
  packageFiles: [repoPathOf("packages/a/disciplines.eslint.mjs")],
  rules: new Map([["loop-keyword#loops", "hone/no-loops"]]),
};

const EMPTY_RUN: NamedEngineRunRequest = {
  repoRoot: absoluteRootOf("/repo"),
  installRoot: absoluteRootOf("/install"),
  files: [],
  trackedPaths: [],
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  testFiles: { suffixes: ["test"], folders: [] },
  bindings: [],
};

const CURRENT_REPORT: NamedChecksRunReport = {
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
};

describe("createVersionOneEslintMeasurement", () => {
  it("runs ESLint's bindings under the version 1 projection's names and reports the run with its unapplied slices", async () => {
    const run: NamedEngineRunRequest = {
      ...EMPTY_RUN,
      files: [repoPathOf("src/a.ts")],
      trackedPaths: [repoPathOf("src/a.ts")],
      bindings: [ESLINT_BINDING, WALKER_BINDING],
    };
    const projectedRun = vi.fn<ProjectedRun>().mockResolvedValue({
      outcome: "ok",
      value: { report: CURRENT_REPORT, unappliedSlices: [repoPathOf("packages/b")] },
    });
    const measure = createVersionOneEslintMeasurement({
      loadProjectedRun: async () => ({ outcome: "ok", value: projectedRun }),
    });

    const measured = await measure({ run, projection: PROJECTION });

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
      run: { ...run, bindings: [ESLINT_BINDING] },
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
      loadProjectedRun: async () => ({
        outcome: "failed",
        error: { kind: "tool-failed", detail: "ESLint is not installed" },
      }),
    });

    const measured = await measure({ run: EMPTY_RUN, projection: PROJECTION });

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
      loadProjectedRun: async () => ({
        outcome: "ok",
        value: vi.fn<ProjectedRun>().mockResolvedValue({
          outcome: "failed",
          error: { kind: "team-config-unloadable", detail: "broken" },
        }),
      }),
    });

    const measured = await measure({ run: EMPTY_RUN, projection: PROJECTION });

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
