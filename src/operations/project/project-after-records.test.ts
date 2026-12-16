import { assert, describe, expect, it, vi } from "vitest";

import type { BaseReads } from "../../application/ports/base-reads.ts";
import type { FileRemovalPort } from "../../application/ports/file-system/file-removal-port.ts";
import type { VersionTwoStages } from "../../application/run/version-two-run.ts";
import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
import type { Check } from "../../domain/language-layer/symptom-catalogue.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import { projectAfterRecords } from "./project-after-records.ts";

const SETTINGS_ABSENT: RunLoadFailure = {
  context: "shared",
  failure: { kind: "config-absent", repo: "/repo" },
};

const createCatalogueFailingStages = (): VersionTwoStages => ({
  catalogue: vi
    .fn<VersionTwoStages["catalogue"]>()
    .mockReturnValue({ outcome: "failed", error: SETTINGS_ABSENT }),
  settings: vi.fn<VersionTwoStages["settings"]>(),
  base: vi
    .fn<VersionTwoStages["base"]>()
    .mockReturnValue({ outcome: "ok", value: { measured: "no", base: { state: "not-given" } } }),
  reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue({
    records: vi.fn<BaseReads["records"]>(),
    renamed: vi.fn<BaseReads["renamed"]>(),
    changedFiles: vi.fn<BaseReads["changedFiles"]>(),
    changes: vi.fn<BaseReads["changes"]>(),
    comparability: vi.fn<BaseReads["comparability"]>(),
    landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
  }),
  records: vi.fn<VersionTwoStages["records"]>(),
  tree: vi.fn<VersionTwoStages["tree"]>(),
  engines: vi.fn<VersionTwoStages["engines"]>(),
  projections: vi.fn<VersionTwoStages["projections"]>(),
  renamed: vi
    .fn<VersionTwoStages["renamed"]>()
    .mockReturnValue({ measured: "yes", renamed: new Map() }),
  touched: vi.fn<VersionTwoStages["touched"]>(),
});

const createProjectingStages = (request: { readonly removed: RepoPath }): VersionTwoStages => ({
  ...createCatalogueFailingStages(),
  catalogue: () => ({
    outcome: "ok",
    value: {
      principles: [],
      rules: [],
      cases: [],
      recipes: [],
      recordKinds: [],
      engines: [],
      symptoms: [],
      clauses: [],
      checks: [],
      namedBans: [],
    },
  }),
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
  records: () => ({
    outcome: "ok",
    value: {
      records: [],
      refused: [],
      notes: [],
      base: { measured: "yes", placements: [] },
    },
  }),
  tree: () => ({
    outcome: "ok",
    value: {
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
      nestedRepositories: [],
      unmatchedExcludes: [],
      fixtureFiles: [],
    },
  }),
  projections: vi.fn<VersionTwoStages["projections"]>().mockResolvedValue({
    outcome: "ok",
    value: [{ kind: "remove", file: request.removed }],
  }),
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
    const stages = createProjectingStages({ removed: removed.value });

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
