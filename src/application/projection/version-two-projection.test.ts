import { describe, expect, it, vi } from "vitest";

import type {
  RecordKind,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type { RecordsReading } from "../../domain/records/hone-records/hone-record.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { CheckedTree } from "../../domain/repository/checked-tree.ts";
import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import type { ProjectedFile } from "../../domain/runner/checks-run-report.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import type { BaseReads } from "../ports/base-reads.ts";
import type { NamedSettingsReading } from "../run/settings/read-settings.ts";
import type { VersionTwoStages } from "../run/version-two-run.ts";
import { createVersionTwoProjection } from "./version-two-projection.ts";

const FILE_A = repoPathOf("src/a.ts");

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
  target: undefined,
  conventions: DEFAULT_CONVENTIONS,
  notes: [],
};

const RECORDS: RecordsReading = {
  records: [],
  refused: [],
  notes: [],
  base: { measured: "yes", placements: [] },
};

const TREE: CheckedTree = { tracked: [FILE_A], unchecked: [], declaredConfigRoots: [] };

const WRITTEN: ProjectedFile = {
  kind: "write",
  file: repoPathOf("hone.eslint.mjs"),
  text: "export default [];\n",
};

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

const BASE_READS: BaseReads = {
  records: vi.fn<BaseReads["records"]>(),
  renamed: vi.fn<BaseReads["renamed"]>(),
  changedFiles: vi.fn<BaseReads["changedFiles"]>(),
  changes: vi.fn<BaseReads["changes"]>(),
  comparability: vi.fn<BaseReads["comparability"]>(),
  landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
};

const createStubStages = (request: Partial<VersionTwoStages>): VersionTwoStages => ({
  catalogue: vi
    .fn<VersionTwoStages["catalogue"]>()
    .mockReturnValue({ outcome: "ok", value: REPORT_CATALOGUE }),
  settings: vi
    .fn<VersionTwoStages["settings"]>()
    .mockReturnValue({ outcome: "ok", value: SETTINGS }),
  base: vi
    .fn<VersionTwoStages["base"]>()
    .mockReturnValue({ outcome: "ok", value: { measured: "no", base: { state: "not-given" } } }),
  reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue(BASE_READS),
  records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({ outcome: "ok", value: RECORDS }),
  tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
    outcome: "ok",
    value: { tree: TREE, nestedRepositories: [], unmatchedExcludes: [] },
  }),
  engines: vi.fn<VersionTwoStages["engines"]>(),
  projections: vi
    .fn<VersionTwoStages["projections"]>()
    .mockResolvedValue({ outcome: "ok", value: [WRITTEN] }),
  renamed: vi
    .fn<VersionTwoStages["renamed"]>()
    .mockReturnValue({ measured: "yes", renamed: new Map() }),
  touched: vi.fn<VersionTwoStages["touched"]>(),
  ...request,
});

describe("createVersionTwoProjection", () => {
  it("gives the files the projection stage wrote, over the checks, settings, records and tree that were read", async () => {
    const stages = createStubStages({});

    const projection = await createVersionTwoProjection({ stages });

    expect(projection).toEqual({ outcome: "ok", value: [WRITTEN] });
    expect(vi.mocked(stages.projections).mock.calls).toEqual([
      [
        {
          settings: SETTINGS,
          records: RECORDS,
          tree: TREE,
          checks: [],
        },
      ],
    ]);
  });

  it("asks for no base and reads the records with the base left unmeasured", async () => {
    const stages = createStubStages({});

    await createVersionTwoProjection({ stages });

    expect({
      base: vi.mocked(stages.base).mock.calls,
      reads: vi.mocked(stages.reads).mock.calls,
      records: vi.mocked(stages.records).mock.calls,
    }).toEqual({
      base: [[{ request: { kind: "none" } }]],
      reads: [[{ base: { measured: "no", base: { state: "not-given" } } }]],
      records: [[{ catalogue: REPORT_CATALOGUE, recordsAtBase: BASE_READS.records }]],
    });
  });

  it("runs no engine and measures nothing", async () => {
    const stages = createStubStages({});

    await createVersionTwoProjection({ stages });

    expect({
      engines: vi.mocked(stages.engines).mock.calls,
      renamed: vi.mocked(stages.renamed).mock.calls,
      touched: vi.mocked(stages.touched).mock.calls,
    }).toEqual({ engines: [], renamed: [], touched: [] });
  });

  it("fails with the catalogue's failure and reads nothing more when the catalogue cannot be read", async () => {
    const stages = createStubStages({
      catalogue: vi
        .fn<VersionTwoStages["catalogue"]>()
        .mockReturnValue({ outcome: "failed", error: CATALOGUE_UNREAD }),
    });

    const projection = await createVersionTwoProjection({ stages });

    expect(projection).toEqual({
      outcome: "failed",
      error: CATALOGUE_UNREAD,
    });
    expect(vi.mocked(stages.settings).mock.calls).toEqual([]);
  });

  it("fails with the settings' failure and projects nothing when the settings cannot be read", async () => {
    const stages = createStubStages({
      settings: vi
        .fn<VersionTwoStages["settings"]>()
        .mockReturnValue({ outcome: "failed", error: SETTINGS_ABSENT }),
    });

    const projection = await createVersionTwoProjection({ stages });

    expect(projection).toEqual({
      outcome: "failed",
      error: SETTINGS_ABSENT,
    });
    expect(vi.mocked(stages.projections).mock.calls).toEqual([]);
  });

  it("fails with the records' failure and projects nothing when the records cannot be read", async () => {
    const refused: RunLoadFailure = {
      context: "records",
      failure: {
        kind: "records-documents",
        refusals: [{ kind: "not-a-records-file", file: repoPathOf("hone-records/notes.txt") }],
      },
    };
    const stages = createStubStages({
      records: vi
        .fn<VersionTwoStages["records"]>()
        .mockReturnValue({ outcome: "failed", error: refused }),
    });

    const projection = await createVersionTwoProjection({ stages });

    expect(projection).toEqual({
      outcome: "failed",
      error: refused,
    });
    expect(vi.mocked(stages.projections).mock.calls).toEqual([]);
  });

  it("fails with the tree's failure and projects nothing when a declared config root holds no tracked file", async () => {
    const untracked: RunLoadFailure = {
      context: "shared",
      failure: { kind: "config-root-untracked", root: repoPathOf("packages/web") },
    };
    const stages = createStubStages({
      tree: vi
        .fn<VersionTwoStages["tree"]>()
        .mockReturnValue({ outcome: "failed", error: untracked }),
    });

    const projection = await createVersionTwoProjection({ stages });

    expect(projection).toEqual({
      outcome: "failed",
      error: untracked,
    });
    expect(vi.mocked(stages.projections).mock.calls).toEqual([]);
  });

  it("fails with the projection stage's failure", async () => {
    const failure: RunLoadFailure = {
      context: "engines",
      failure: {
        kind: "engine-failed",
        engine: "eslint",
        failure: { kind: "tool-failed", detail: "ESLint could not produce a projection" },
      },
    };
    const stages = createStubStages({
      projections: vi
        .fn<VersionTwoStages["projections"]>()
        .mockResolvedValue({ outcome: "failed", error: failure }),
    });

    const projection = await createVersionTwoProjection({ stages });

    expect(projection).toEqual({
      outcome: "failed",
      error: failure,
    });
  });
});
