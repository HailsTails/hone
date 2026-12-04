import { describe, expect, it, vi } from "vitest";

import type {
  NamedEngineRun,
  NamedEngineRunRequest,
} from "../../../application/ports/engine/engine-run.ts";
import type { CheckedVersionOneProjection } from "../../../application/ports/upgrade/version-one-measurement.ts";
import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { editionOf } from "../../../domain/rule-set/edition-of.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type { RunNamedConfiguration } from "../../engines/protocol/checks/load-named-configuration-run.ts";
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

const RUN: NamedEngineRunRequest = {
  repoRoot: absoluteRootOf("/repo"),
  installRoot: absoluteRootOf("/install"),
  files: [repoPathOf("src/a.ts")],
  trackedPaths: [repoPathOf("src/a.ts")],
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
  bindings: [ESLINT_BINDING, WALKER_BINDING],
};

const PROJECTION: CheckedVersionOneProjection = {
  settingsFile: "disciplines.json",
  projectionFile: repoPathOf("disciplines.eslint.mjs"),
  packageFiles: [repoPathOf("packages/a/disciplines.eslint.mjs")],
  rules: new Map([["loop-keyword#loops", "hone/no-loops"]]),
};

const ESLINT_RUN: NamedEngineRun = {
  mechanism: "eslint",
  coverableKinds: ["config-override", "inline-disable"],
  projection: "current-with-file",
  projectionFile: repoPathOf("disciplines.eslint.mjs"),
  coverage: { kind: "scoped", candidateFiles: [repoPathOf("src/a.ts")], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
  hits: [],
  nativeExceptions: [],
  measured: [],
};

describe("createVersionOneEslintMeasurement", () => {
  it("runs ESLint's bindings under the version 1 projection's names and gives back the measurement", async () => {
    const runNamedConfiguration = vi.fn<RunNamedConfiguration>().mockResolvedValue({
      outcome: "ok",
      value: { report: ESLINT_RUN, unappliedSlices: [repoPathOf("packages/b")] },
    });
    const measure = createVersionOneEslintMeasurement({
      loadNamedConfigurationRun: async () => ({ outcome: "ok", value: runNamedConfiguration }),
    });

    const measured = await measure({ run: RUN, projection: PROJECTION });

    expect({ measured, calls: runNamedConfiguration.mock.calls }).toStrictEqual({
      measured: {
        outcome: "ok",
        value: { report: ESLINT_RUN, unappliedSlices: ["packages/b"] },
      },
      calls: [
        [
          {
            run: { ...RUN, bindings: [ESLINT_BINDING] },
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
    const measure = createVersionOneEslintMeasurement({
      loadNamedConfigurationRun: async () => ({
        outcome: "failed",
        error: { kind: "runner-invalid", mechanism: "eslint", detail: "no runner module" },
      }),
    });

    const measured = await measure({ run: RUN, projection: PROJECTION });

    expect(measured).toStrictEqual({
      outcome: "failed",
      error: { kind: "runner-invalid", mechanism: "eslint", detail: "no runner module" },
    });
  });
});
