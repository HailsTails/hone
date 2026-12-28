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
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import { versionTwoProjectedOf } from "./version-two-project-command.ts";

const SETTINGS_ABSENT: RunLoadFailure = {
  context: "settings",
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
    changes: vi.fn<BaseReads["changes"]>(),
    comparability: vi.fn<BaseReads["comparability"]>(),
    changedFiles: vi.fn<BaseReads["changedFiles"]>(),
    vendoredChanges: vi.fn<BaseReads["vendoredChanges"]>(),
    landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
  }),
  records: vi.fn<VersionTwoStages["records"]>(),
  notInGit: () => [],
  tree: vi.fn<VersionTwoStages["tree"]>(),
  engines: vi.fn<VersionTwoStages["engines"]>(),
  projections: vi.fn<VersionTwoStages["projections"]>(),
  renamed: vi
    .fn<VersionTwoStages["renamed"]>()
    .mockReturnValue({ measured: "yes", renamed: new Map() }),
  touched: vi.fn<VersionTwoStages["touched"]>(),
});

const loadProjectionStages = (catalogue: VersionTwoStages["catalogue"]): VersionTwoStages => ({
  ...createCatalogueFailingStages(),
  catalogue,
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
      unmatchedFixtures: [],
      fixtureFiles: [],
      vendoredFiles: [],
    },
  }),
});

describe("versionTwoProjectedOf", () => {
  it("passes a projected removal to the file removal port", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const file = createRepoPath("hone.eslint.ts");
    assert(file.outcome === "ok");
    const remove = vi
      .fn<FileRemovalPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });

    const projected = await versionTwoProjectedOf({
      stages: {
        ...loadProjectionStages(() => ({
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
        })),
        projections: vi.fn<VersionTwoStages["projections"]>().mockResolvedValue({
          outcome: "ok",
          value: [{ kind: "remove", file: file.value }],
        }),
      },
      fileRemoval: { remove },
      fileText: { read: vi.fn(), exists: vi.fn(), write: vi.fn() },
      path: { join: vi.fn().mockReturnValue("/repo/hone.eslint.ts") },
      repoRoot: repoRoot.value,
    });

    expect({ projected, removed: remove.mock.calls }).toEqual({
      projected: { outcome: "ok", value: [{ path: "hone.eslint.ts", effect: "removed" }] },
      removed: [[{ path: "/repo/hone.eslint.ts" }]],
    });
  });
  it("gives the stages' load failure and writes nothing", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const fileText = { read: vi.fn(), exists: vi.fn(), write: vi.fn() };
    const path = { join: vi.fn() };

    const projected = await versionTwoProjectedOf({
      stages: loadProjectionStages(createCatalogueFailingStages().catalogue),
      fileRemoval: { remove: vi.fn() },
      fileText,
      path,
      repoRoot: repoRoot.value,
    });

    expect(projected).toEqual({ outcome: "failed", error: SETTINGS_ABSENT });
    expect(fileText.write).not.toHaveBeenCalled();
  });
});
