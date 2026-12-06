import { assert, describe, expect, it, vi } from "vitest";

import type {
  RecordKind,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type { RecordsReading } from "../../domain/records/hone-records/hone-record.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { ProjectedFile } from "../../domain/runner/checks-run-report.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import type { NamedSettingsReading } from "../run/settings/read-settings.ts";
import type { VersionTwoStages } from "../run/version-two-run.ts";
import { versionTwoProjectionOver } from "./version-two-projection.ts";

const SOURCE_FILE = "src/a.ts";

const PROJECTED_FILE = "hone.eslint.mjs";

const DEBT: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const AUTHORISED_LOCATION: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const REPORT_CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [AUTHORISED_LOCATION, DEBT],
  symptoms: [],
  clauses: [],
  checks: [],
  namedBans: [],
};

const SETTINGS: NamedSettingsReading = {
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
  conventions: DEFAULT_CONVENTIONS,
  notes: [],
};

const RECORDS: RecordsReading = {
  records: [],
  refused: [],
  notes: [],
  base: { measured: "yes", placements: [] },
};

const WRITTEN = {
  kind: "write",
  text: "export default [];\n",
} satisfies Omit<ProjectedFile, "file">;

const CATALOGUE_UNREAD: RunLoadFailure = {
  context: "shared",
  failure: {
    kind: "catalogue-not-read",
    path: "/install/rules/typescript/symptoms.json",
    reason: { reason: "absent" },
  },
};

const SETTINGS_ABSENT: RunLoadFailure = {
  context: "shared",
  failure: { kind: "config-absent", repo: "/repo" },
};

const stagesGiving = (request: {
  readonly stages: Partial<VersionTwoStages>;
  readonly sourceFile: RepoPath;
  readonly projectedFile: RepoPath;
}): VersionTwoStages => ({
  catalogue: vi
    .fn<VersionTwoStages["catalogue"]>()
    .mockReturnValue({ outcome: "ok", value: REPORT_CATALOGUE }),
  settings: vi
    .fn<VersionTwoStages["settings"]>()
    .mockReturnValue({ outcome: "ok", value: SETTINGS }),
  records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({ outcome: "ok", value: RECORDS }),
  tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
    outcome: "ok",
    value: {
      tree: { tracked: [request.sourceFile], declaredConfigRoots: [] },
      unmatchedExcludes: [],
    },
  }),
  engines: vi.fn<VersionTwoStages["engines"]>(),
  projections: vi
    .fn<VersionTwoStages["projections"]>()
    .mockResolvedValue({ outcome: "ok", value: [{ ...WRITTEN, file: request.projectedFile }] }),
  renamed: vi
    .fn<VersionTwoStages["renamed"]>()
    .mockReturnValue({ measured: "yes", renamed: new Map() }),
  touched: vi.fn<VersionTwoStages["touched"]>(),
  ...request.stages,
});

describe("versionTwoProjectionOver", () => {
  it("gives the files the projection stage wrote, over the checks, settings, records and tree that were read", async () => {
    const sourceFile = createRepoPath(SOURCE_FILE);
    assert(sourceFile.outcome === "ok");
    const projectedFile = createRepoPath(PROJECTED_FILE);
    assert(projectedFile.outcome === "ok");
    const stages = stagesGiving({
      stages: {},
      sourceFile: sourceFile.value,
      projectedFile: projectedFile.value,
    });
    const projection = await versionTwoProjectionOver({ stages });

    expect(projection).toEqual({
      outcome: "ok",
      value: [{ ...WRITTEN, file: projectedFile.value }],
    });
    expect(vi.mocked(stages.projections).mock.calls).toEqual([
      [
        {
          settings: SETTINGS,
          records: RECORDS,
          tree: { tracked: [sourceFile.value], declaredConfigRoots: [] },
          checks: [],
        },
      ],
    ]);
  });

  it("runs no engine and measures nothing", async () => {
    const sourceFile = createRepoPath(SOURCE_FILE);
    assert(sourceFile.outcome === "ok");
    const projectedFile = createRepoPath(PROJECTED_FILE);
    assert(projectedFile.outcome === "ok");
    const stages = stagesGiving({
      stages: {},
      sourceFile: sourceFile.value,
      projectedFile: projectedFile.value,
    });
    await versionTwoProjectionOver({ stages });
    expect({
      engines: vi.mocked(stages.engines).mock.calls,
      renamed: vi.mocked(stages.renamed).mock.calls,
      touched: vi.mocked(stages.touched).mock.calls,
    }).toEqual({ engines: [], renamed: [], touched: [] });
  });

  it("fails with the catalogue's failure and reads nothing more when the catalogue cannot be read", async () => {
    const sourceFile = createRepoPath(SOURCE_FILE);
    assert(sourceFile.outcome === "ok");
    const projectedFile = createRepoPath(PROJECTED_FILE);
    assert(projectedFile.outcome === "ok");
    const stages = stagesGiving({
      stages: {
        catalogue: vi
          .fn<VersionTwoStages["catalogue"]>()
          .mockReturnValue({ outcome: "failed", error: CATALOGUE_UNREAD }),
      },
      sourceFile: sourceFile.value,
      projectedFile: projectedFile.value,
    });
    const projection = await versionTwoProjectionOver({ stages });

    expect(projection).toEqual({
      outcome: "failed",
      error: CATALOGUE_UNREAD,
    });
    expect(vi.mocked(stages.settings).mock.calls).toEqual([]);
  });

  it("fails with the settings' failure and projects nothing when the settings cannot be read", async () => {
    const sourceFile = createRepoPath(SOURCE_FILE);
    assert(sourceFile.outcome === "ok");
    const projectedFile = createRepoPath(PROJECTED_FILE);
    assert(projectedFile.outcome === "ok");
    const stages = stagesGiving({
      stages: {
        settings: vi
          .fn<VersionTwoStages["settings"]>()
          .mockReturnValue({ outcome: "failed", error: SETTINGS_ABSENT }),
      },
      sourceFile: sourceFile.value,
      projectedFile: projectedFile.value,
    });
    const projection = await versionTwoProjectionOver({ stages });

    expect(projection).toEqual({
      outcome: "failed",
      error: SETTINGS_ABSENT,
    });
    expect(vi.mocked(stages.projections).mock.calls).toEqual([]);
  });

  it("fails with the records' failure and projects nothing when the records cannot be read", async () => {
    const sourceFile = createRepoPath(SOURCE_FILE);
    assert(sourceFile.outcome === "ok");
    const projectedFile = createRepoPath(PROJECTED_FILE);
    assert(projectedFile.outcome === "ok");
    const notesTxtFile = createRepoPath("hone-records/notes.txt");
    assert(notesTxtFile.outcome === "ok");

    const refused: RunLoadFailure = {
      context: "records",
      failure: {
        kind: "records-documents",
        refusals: [{ kind: "not-a-records-file", file: notesTxtFile.value }],
      },
    };
    const stages = stagesGiving({
      stages: {
        records: vi
          .fn<VersionTwoStages["records"]>()
          .mockReturnValue({ outcome: "failed", error: refused }),
      },
      sourceFile: sourceFile.value,
      projectedFile: projectedFile.value,
    });
    const projection = await versionTwoProjectionOver({ stages });

    expect(projection).toEqual({
      outcome: "failed",
      error: refused,
    });
    expect(vi.mocked(stages.projections).mock.calls).toEqual([]);
  });

  it("fails with the tree's failure and projects nothing when a declared config root holds no tracked file", async () => {
    const sourceFile = createRepoPath(SOURCE_FILE);
    assert(sourceFile.outcome === "ok");
    const projectedFile = createRepoPath(PROJECTED_FILE);
    assert(projectedFile.outcome === "ok");
    const webFolder = createRepoPath("packages/web");
    assert(webFolder.outcome === "ok");

    const untracked: RunLoadFailure = {
      context: "shared",
      failure: { kind: "config-root-untracked", root: webFolder.value },
    };
    const stages = stagesGiving({
      stages: {
        tree: vi
          .fn<VersionTwoStages["tree"]>()
          .mockReturnValue({ outcome: "failed", error: untracked }),
      },
      sourceFile: sourceFile.value,
      projectedFile: projectedFile.value,
    });
    const projection = await versionTwoProjectionOver({ stages });

    expect(projection).toEqual({
      outcome: "failed",
      error: untracked,
    });
    expect(vi.mocked(stages.projections).mock.calls).toEqual([]);
  });

  it("fails with the projection stage's failure", async () => {
    const sourceFile = createRepoPath(SOURCE_FILE);
    assert(sourceFile.outcome === "ok");
    const projectedFile = createRepoPath(PROJECTED_FILE);
    assert(projectedFile.outcome === "ok");
    const failure: RunLoadFailure = {
      context: "engines",
      failure: {
        kind: "engine-failed",
        engine: "eslint",
        failure: { kind: "tool-failed", detail: "ESLint could not produce a projection" },
      },
    };
    const stages = stagesGiving({
      stages: {
        projections: vi
          .fn<VersionTwoStages["projections"]>()
          .mockResolvedValue({ outcome: "failed", error: failure }),
      },
      sourceFile: sourceFile.value,
      projectedFile: projectedFile.value,
    });
    const projection = await versionTwoProjectionOver({ stages });

    expect(projection).toEqual({
      outcome: "failed",
      error: failure,
    });
  });
});
