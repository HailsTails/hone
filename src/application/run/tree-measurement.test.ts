import { assert, describe, expect, it, vi } from "vitest";

import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
import { createToolRuleSetInEffect } from "../../domain/language-layer/rule-sets-in-effect.ts";
import type { Check } from "../../domain/language-layer/symptom-catalogue.ts";
import { areRepoPaths } from "../../domain/repository/repo-paths.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import type { BaseReads } from "../ports/base-reads.ts";
import type { NamedEngineRun } from "../ports/engine/engine-run.ts";
import type { ToolRuleContent } from "./tool-catalogue.ts";
import { measureEnginesOverTree } from "./tree-measurement.ts";
import type { VersionTwoStages } from "./version-two-run.ts";

const EMPTY_RULE_CONTENT: ToolRuleContent = {
  tool: createToolRuleSetInEffect({
    tool: {
      principles: [],
      rules: [],
      cases: [],
      recipes: [],
      recordKinds: [],
      symptoms: [],
      reviewOnlyChecks: [],
      checks: [],
      namedBans: [],
    },
  }),
  createRuleContent: vi.fn<ToolRuleContent["createRuleContent"]>(),
};

const createStages = (request: {
  readonly catalogue: VersionTwoStages["catalogue"];
  readonly engines: VersionTwoStages["engines"];
  readonly base: VersionTwoStages["base"];
}): Pick<
  VersionTwoStages,
  "catalogue" | "settings" | "base" | "reads" | "records" | "engines"
> => ({
  catalogue: request.catalogue,
  settings: () => ({
    outcome: "ok",
    value: {
      available: [],
      selection: {
        selected: [],
        notAdopted: [],
        notRun: [],
        excluded: [],
        eslintConfigRoots: [],
      },
      runSettings: { reportOutput: "actionable", assessment: { forfeiture: "this-run" } },
      eslintConfigLookup: { lookup: "detected" },
      eslintProjectionKind: "mjs",
      target: "origin/main",
      conventions: DEFAULT_CONVENTIONS,
      content: createRuleContent<Check>({ catalogues: [] }),
      notes: [],
    },
  }),
  base: request.base,
  reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue({
    records: vi.fn<BaseReads["records"]>(),
    renamed: vi.fn<BaseReads["renamed"]>(),
    changedFiles: vi.fn<BaseReads["changedFiles"]>(),
    vendoredChanges: vi.fn<BaseReads["vendoredChanges"]>(),
    changes: vi.fn<BaseReads["changes"]>(),
    comparability: vi.fn<BaseReads["comparability"]>(),
    landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
  }),
  records: () => ({
    outcome: "ok",
    value: { records: [], refused: [], notes: [], base: { measured: "yes", placements: [] } },
  }),
  engines: request.engines,
});

describe("measureEnginesOverTree", () => {
  it("gives back the failure of reading the catalogue, measuring nothing", async () => {
    const engines = vi.fn<VersionTwoStages["engines"]>();
    const stages = createStages({
      catalogue: vi.fn<VersionTwoStages["catalogue"]>().mockReturnValue({
        outcome: "failed",
        error: { context: "settings", failure: { kind: "config-absent", repo: "/repo" } },
      }),
      engines,
      base: vi.fn<VersionTwoStages["base"]>(),
    });

    const measured = await measureEnginesOverTree({
      stages,
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
    });

    expect({ measured, measuredBy: engines.mock.calls }).toEqual({
      measured: {
        outcome: "failed",
        error: { context: "settings", failure: { kind: "config-absent", repo: "/repo" } },
      },
      measuredBy: [],
    });
  });

  it("measures the tree it is handed, asking for no base even where the settings name a target, and gives back each engine's run", async () => {
    const paths = { orderFile: "src/order.ts", generatedFile: "src/generated.ts" };
    assert(areRepoPaths(paths));
    const tree = {
      tracked: [paths.orderFile],
      unchecked: [paths.generatedFile],
      declaredConfigRoots: [],
    };
    const run: NamedEngineRun = {
      engine: "walker",
      coverableKinds: [],
      hits: [],
      measured: [],
      nativeExceptions: [],
      projection: "none",
      coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
      comparedOutputs: [],
      slices: [],
      unprojectedFolders: [],
      misnamedRuleIds: [],
    };
    const engines = vi
      .fn<VersionTwoStages["engines"]>()
      .mockResolvedValue({ outcome: "ok", value: [run, { ...run, engine: "eslint" }] });
    const base = vi
      .fn<VersionTwoStages["base"]>()
      .mockReturnValue({ outcome: "ok", value: { measured: "no", base: { state: "not-given" } } });
    const stages = createStages({
      catalogue: () => ({ outcome: "ok", value: EMPTY_RULE_CONTENT }),
      engines,
      base,
    });

    const measured = await measureEnginesOverTree({ stages, tree });

    const [firstCall, ...laterCalls] = engines.mock.calls;
    assert(firstCall !== undefined);
    expect({
      measured,
      measuredTree: firstCall[0].tree,
      laterCalls,
      asked: base.mock.calls,
    }).toEqual({
      measured: { outcome: "ok", value: [run, { ...run, engine: "eslint" }] },
      measuredTree: tree,
      laterCalls: [],
      asked: [[{ request: { kind: "none" } }]],
    });
  });

  it("gives back the engines' failure, not an empty measurement", async () => {
    const stages = createStages({
      catalogue: () => ({ outcome: "ok", value: EMPTY_RULE_CONTENT }),
      engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
        outcome: "failed",
        error: { context: "settings", failure: { kind: "config-absent", repo: "/repo" } },
      }),
      base: vi.fn<VersionTwoStages["base"]>().mockReturnValue({
        outcome: "ok",
        value: { measured: "no", base: { state: "not-given" } },
      }),
    });

    const measured = await measureEnginesOverTree({
      stages,
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
    });

    expect(measured).toEqual({
      outcome: "failed",
      error: { context: "settings", failure: { kind: "config-absent", repo: "/repo" } },
    });
  });
});
