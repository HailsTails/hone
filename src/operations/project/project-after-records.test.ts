import { assert, describe, expect, it, vi } from "vitest";

import type { BaseReads } from "../../application/ports/base-reads.ts";
import type { FileRemovalPort } from "../../application/ports/file-system/file-removal-port.ts";
import type { ToolRuleContent } from "../../application/run/tool-catalogue.ts";
import type { VersionTwoStages } from "../../application/run/version-two-run.ts";
import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
import { createToolRuleSetInEffect } from "../../domain/language-layer/rule-sets-in-effect.ts";
import type { Check } from "../../domain/language-layer/symptom-catalogue.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../domain/repository/repo-paths.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import {
  projectAfterPrunedDebt,
  projectAfterRecordedDebt,
  projectAfterRecords,
} from "./project-after-records.ts";

const SETTINGS_ABSENT: RunLoadFailure = {
  context: "settings",
  failure: { kind: "config-absent", repo: "/repo" },
};

const createStages = (request: {
  readonly catalogue: VersionTwoStages["catalogue"];
  readonly projections: VersionTwoStages["projections"];
}): VersionTwoStages => ({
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
      target: undefined,
      conventions: DEFAULT_CONVENTIONS,
      content: createRuleContent<Check>({ catalogues: [] }),
      notes: [],
    },
  }),
  base: vi
    .fn<VersionTwoStages["base"]>()
    .mockReturnValue({ outcome: "ok", value: { measured: "no", base: { state: "not-given" } } }),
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
  notInGit: () => [],
  tree: () => ({
    outcome: "ok",
    value: {
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
      nestedRepositories: [],
      unmatchedExcludes: [],
      unmatchedFixtures: [],
      fixtureFiles: [],
      vendoredFiles: [],
    },
  }),
  engines: vi.fn<VersionTwoStages["engines"]>(),
  projections: request.projections,
  renamed: vi
    .fn<VersionTwoStages["renamed"]>()
    .mockReturnValue({ measured: "yes", renamed: new Map() }),
  touched: vi.fn<VersionTwoStages["touched"]>(),
});

const createCatalogueFailingStages = (): VersionTwoStages =>
  createStages({
    catalogue: vi
      .fn<VersionTwoStages["catalogue"]>()
      .mockReturnValue({ outcome: "failed", error: SETTINGS_ABSENT }),
    projections: vi.fn<VersionTwoStages["projections"]>(),
  });

describe("projectAfterRecords", () => {
  it("writes no projection when the command changed no record, reading nothing", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const stages = createCatalogueFailingStages();

    const step = await projectAfterRecords({
      change: "unchanged",
      stages,
      fileRemoval: { remove: vi.fn() },
      fileText: { read: vi.fn(), exists: vi.fn(), write: vi.fn() },
      path: { join: vi.fn() },
      repoRoot: repoRoot.value,
    });

    const catalogueReads = vi.mocked(stages.catalogue).mock.calls.length;

    expect({ step, catalogueReads }).toEqual({
      step: { step: "not-needed" },
      catalogueReads: 0,
    });
  });

  it("gives back the projection's failure as the step that failed once records changed", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");

    const step = await projectAfterRecords({
      change: "changed",
      stages: createCatalogueFailingStages(),
      fileRemoval: { remove: vi.fn() },
      fileText: { read: vi.fn(), exists: vi.fn(), write: vi.fn() },
      path: { join: vi.fn() },
      repoRoot: repoRoot.value,
    });

    expect(step).toEqual({ step: "failed", failure: SETTINGS_ABSENT });
  });

  it("writes the projection once records changed and gives back each file it wrote or removed", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const remove = vi
      .fn<FileRemovalPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const removed = createRepoPath("hone.eslint.ts");
    assert(removed.outcome === "ok");
    const stages = createStages({
      catalogue: () => ({
        outcome: "ok",
        value: {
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
        },
      }),
      projections: async () => ({
        outcome: "ok",
        value: [{ kind: "remove", file: removed.value }],
      }),
    });

    const step = await projectAfterRecords({
      change: "changed",
      stages,
      fileRemoval: { remove },
      fileText: { read: vi.fn(), exists: vi.fn(), write: vi.fn() },
      path: { join: vi.fn().mockReturnValue("/repo/hone.eslint.ts") },
      repoRoot: repoRoot.value,
    });

    expect({ step, removed: remove.mock.calls }).toEqual({
      step: { step: "projected", writes: [{ path: "hone.eslint.ts", effect: "removed" }] },
      removed: [[{ path: "/repo/hone.eslint.ts" }]],
    });
  });
});

describe("projectAfterRecordedDebt", () => {
  it("writes no projection when record-debt changed no record, reading nothing", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const stages = createCatalogueFailingStages();

    const step = await projectAfterRecordedDebt({
      recorded: { outcomes: [], recounted: [], moved: [] },
      stages,
      fileRemoval: { remove: vi.fn() },
      fileText: { read: vi.fn(), exists: vi.fn(), write: vi.fn() },
      path: { join: vi.fn() },
      repoRoot: repoRoot.value,
    });

    const catalogueReads = vi.mocked(stages.catalogue).mock.calls.length;

    expect({ step, catalogueReads }).toEqual({ step: { step: "not-needed" }, catalogueReads: 0 });
  });

  it("projects once record-debt moved a record to a renamed file", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const paths = { debtFile: "hone-records/debt/loop-keyword.json", renamed: "src/renamed.ts" };
    assert(areRepoPaths(paths));

    const step = await projectAfterRecordedDebt({
      recorded: {
        outcomes: [],
        recounted: [],
        moved: [{ place: { file: paths.debtFile, index: 0 }, file: paths.renamed }],
      },
      stages: createCatalogueFailingStages(),
      fileRemoval: { remove: vi.fn() },
      fileText: { read: vi.fn(), exists: vi.fn(), write: vi.fn() },
      path: { join: vi.fn() },
      repoRoot: repoRoot.value,
    });

    expect(step).toEqual({ step: "failed", failure: SETTINGS_ABSENT });
  });
});

describe("projectAfterPrunedDebt", () => {
  it("writes no projection when prune-debt removed nothing, reading nothing", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const stages = createCatalogueFailingStages();

    const step = await projectAfterPrunedDebt({
      pruned: { debts: { removed: [], recounted: [] }, records: [], excludes: [], fixtures: [] },
      stages,
      fileRemoval: { remove: vi.fn() },
      fileText: { read: vi.fn(), exists: vi.fn(), write: vi.fn() },
      path: { join: vi.fn() },
      repoRoot: repoRoot.value,
    });

    const catalogueReads = vi.mocked(stages.catalogue).mock.calls.length;

    expect({ step, catalogueReads }).toEqual({ step: { step: "not-needed" }, catalogueReads: 0 });
  });

  it("projects once prune-debt removed an exclude entry", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const gone = createRepoPath("src/gone");
    assert(gone.outcome === "ok");

    const step = await projectAfterPrunedDebt({
      pruned: {
        debts: { removed: [], recounted: [] },
        records: [],
        excludes: [gone.value],
        fixtures: [],
      },
      stages: createCatalogueFailingStages(),
      fileRemoval: { remove: vi.fn() },
      fileText: { read: vi.fn(), exists: vi.fn(), write: vi.fn() },
      path: { join: vi.fn() },
      repoRoot: repoRoot.value,
    });

    expect(step).toEqual({ step: "failed", failure: SETTINGS_ABSENT });
  });
});
