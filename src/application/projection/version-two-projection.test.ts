import { assert, describe, expect, it, vi } from "vitest";

import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
import { createToolRuleSetInEffect } from "../../domain/language-layer/rule-sets-in-effect.ts";
import type {
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type { RecordsReading } from "../../domain/records/hone-records/hone-record.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { CheckedTree } from "../../domain/repository/checked-tree.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/rule-set-facts.ts";
import type { ProjectedFile } from "../../domain/runner/checks-run-report.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import type { BaseReads } from "../ports/base-reads.ts";
import type { NamedSettingsReading } from "../run/settings/read-settings.ts";
import type { ToolRuleContent } from "../run/tool-catalogue.ts";
import type { VersionTwoStages } from "../run/version-two-run.ts";
import { createVersionTwoProjection } from "./version-two-projection.ts";

const FILE_A = "src/a.ts";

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
  reviewOnlyChecks: [],
  checks: [],
  namedBans: [],
};

const CONTENT = createRuleContent({
  catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
});

const SETTINGS: NamedSettingsReading = {
  content: CONTENT,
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

const WRITTEN_FILE = "hone.eslint.mjs";

const WRITTEN_TEXT = "export default [];\n";

const BASE_READS: BaseReads = {
  records: vi.fn<BaseReads["records"]>(),
  renamed: vi.fn<BaseReads["renamed"]>(),
  changedFiles: vi.fn<BaseReads["changedFiles"]>(),
  vendoredChanges: vi.fn<BaseReads["vendoredChanges"]>(),
  changes: vi.fn<BaseReads["changes"]>(),
  comparability: vi.fn<BaseReads["comparability"]>(),
  landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
};

const createTree = (tracked: RepoPath): CheckedTree => ({
  tracked: [tracked],
  unchecked: [],
  declaredConfigRoots: [],
});

const createWritten = (file: RepoPath): ProjectedFile => ({
  kind: "write",
  file,
  text: WRITTEN_TEXT,
});

const createStubStages = (request: {
  readonly tracked: RepoPath;
  readonly written: RepoPath;
  readonly overrides: Partial<VersionTwoStages>;
}): VersionTwoStages => ({
  catalogue: vi.fn<VersionTwoStages["catalogue"]>().mockReturnValue({
    outcome: "ok",
    value: {
      tool: createToolRuleSetInEffect({ tool: REPORT_CATALOGUE }),
      createRuleContent: vi.fn<ToolRuleContent["createRuleContent"]>(),
    },
  }),
  settings: vi
    .fn<VersionTwoStages["settings"]>()
    .mockReturnValue({ outcome: "ok", value: SETTINGS }),
  base: vi
    .fn<VersionTwoStages["base"]>()
    .mockReturnValue({ outcome: "ok", value: { measured: "no", base: { state: "not-given" } } }),
  reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue(BASE_READS),
  records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({ outcome: "ok", value: RECORDS }),
  notInGit: () => [],
  tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
    outcome: "ok",
    value: {
      tree: createTree(request.tracked),
      nestedRepositories: [],
      unmatchedExcludes: [],
      unmatchedFixtures: [],
      fixtureFiles: [],
      vendoredFiles: [],
    },
  }),
  engines: vi.fn<VersionTwoStages["engines"]>(),
  projections: vi
    .fn<VersionTwoStages["projections"]>()
    .mockResolvedValue({ outcome: "ok", value: [createWritten(request.written)] }),
  renamed: vi
    .fn<VersionTwoStages["renamed"]>()
    .mockReturnValue({ measured: "yes", renamed: new Map() }),
  touched: vi.fn<VersionTwoStages["touched"]>(),
  ...request.overrides,
});

describe("createVersionTwoProjection", () => {
  it("gives the files the projection stage wrote, over the checks, settings, answered files and tree that were read", async () => {
    const tracked = createRepoPath(FILE_A);
    assert(tracked.outcome === "ok");
    const written = createRepoPath(WRITTEN_FILE);
    assert(written.outcome === "ok");
    const stages = createStubStages({
      tracked: tracked.value,
      written: written.value,
      overrides: {},
    });

    const projection = await createVersionTwoProjection({ stages });
    const projectionCalls = vi.mocked(stages.projections).mock.calls;

    expect(projection).toEqual({
      outcome: "ok",
      value: [{ kind: "write", file: WRITTEN_FILE, text: WRITTEN_TEXT }],
    });
    expect(projectionCalls).toEqual([
      [
        {
          settings: SETTINGS,
          answered: [],
          tree: { tracked: [FILE_A], unchecked: [], declaredConfigRoots: [] },
          checks: [],
        },
      ],
    ]);
  });

  it("hands the projection stage the file each of its records answers", async () => {
    const tracked = createRepoPath(FILE_A);
    assert(tracked.outcome === "ok");
    const written = createRepoPath(WRITTEN_FILE);
    assert(written.outcome === "ok");
    const other = createRepoPath("src/b.ts");
    assert(other.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    const debt = {
      kind: "debt",
      symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
      reach: { reaches: "whole-symptom" },
      findings: 1,
      holding: { held: "stated" },
    } as const;
    const records: RecordsReading = {
      ...RECORDS,
      records: [
        { place: { file: debtFile.value, index: 0 }, record: { ...debt, file: tracked.value } },
        { place: { file: debtFile.value, index: 1 }, record: { ...debt, file: other.value } },
      ],
    };
    const stages = createStubStages({
      tracked: tracked.value,
      written: written.value,
      overrides: {
        records: vi
          .fn<VersionTwoStages["records"]>()
          .mockReturnValue({ outcome: "ok", value: records }),
      },
    });

    await createVersionTwoProjection({ stages });
    const [projectionCall] = vi.mocked(stages.projections).mock.calls;

    assert(projectionCall !== undefined, "the projection stage was asked");
    expect(projectionCall[0].answered).toEqual([
      { ruleSet: TOOL_RULE_SET, symptom: "claimed-type", file: tracked.value },
      { ruleSet: TOOL_RULE_SET, symptom: "claimed-type", file: other.value },
    ]);
  });

  it("asks for no base and reads the records with the base left unmeasured", async () => {
    const tracked = createRepoPath(FILE_A);
    assert(tracked.outcome === "ok");
    const written = createRepoPath(WRITTEN_FILE);
    assert(written.outcome === "ok");
    const stages = createStubStages({
      tracked: tracked.value,
      written: written.value,
      overrides: {},
    });

    await createVersionTwoProjection({ stages });
    const baseCalls = vi.mocked(stages.base).mock.calls;
    const readsCalls = vi.mocked(stages.reads).mock.calls;
    const recordsCalls = vi.mocked(stages.records).mock.calls;

    expect({ base: baseCalls, reads: readsCalls, records: recordsCalls }).toEqual({
      base: [[{ request: { kind: "none" } }]],
      reads: [[{ base: { measured: "no", base: { state: "not-given" } } }]],
      records: [[{ content: CONTENT, recordsAtBase: BASE_READS.records }]],
    });
  });

  it("runs no engine and measures nothing", async () => {
    const tracked = createRepoPath(FILE_A);
    assert(tracked.outcome === "ok");
    const written = createRepoPath(WRITTEN_FILE);
    assert(written.outcome === "ok");
    const stages = createStubStages({
      tracked: tracked.value,
      written: written.value,
      overrides: {},
    });

    await createVersionTwoProjection({ stages });
    const enginesCalls = vi.mocked(stages.engines).mock.calls;
    const renamedCalls = vi.mocked(stages.renamed).mock.calls;
    const touchedCalls = vi.mocked(stages.touched).mock.calls;

    expect({ engines: enginesCalls, renamed: renamedCalls, touched: touchedCalls }).toEqual({
      engines: [],
      renamed: [],
      touched: [],
    });
  });

  it("fails with the catalogue's failure and reads nothing more when the catalogue cannot be read", async () => {
    const tracked = createRepoPath(FILE_A);
    assert(tracked.outcome === "ok");
    const written = createRepoPath(WRITTEN_FILE);
    assert(written.outcome === "ok");
    const catalogueUnread: RunLoadFailure = {
      context: "catalogue",
      failure: {
        kind: "catalogue-not-read",
        path: "/install/rules/typescript/symptoms.json",
        reason: { reason: "absent" },
      },
    };
    const stages = createStubStages({
      tracked: tracked.value,
      written: written.value,
      overrides: {
        catalogue: vi
          .fn<VersionTwoStages["catalogue"]>()
          .mockReturnValue({ outcome: "failed", error: catalogueUnread }),
      },
    });

    const projection = await createVersionTwoProjection({ stages });
    const settingsCalls = vi.mocked(stages.settings).mock.calls;

    expect(projection).toEqual({
      outcome: "failed",
      error: catalogueUnread,
    });
    expect(settingsCalls).toEqual([]);
  });

  it("fails with the settings' failure and projects nothing when the settings cannot be read", async () => {
    const tracked = createRepoPath(FILE_A);
    assert(tracked.outcome === "ok");
    const written = createRepoPath(WRITTEN_FILE);
    assert(written.outcome === "ok");
    const settingsAbsent: RunLoadFailure = {
      context: "settings",
      failure: { kind: "config-absent", repo: "/repo" },
    };
    const stages = createStubStages({
      tracked: tracked.value,
      written: written.value,
      overrides: {
        settings: vi
          .fn<VersionTwoStages["settings"]>()
          .mockReturnValue({ outcome: "failed", error: settingsAbsent }),
      },
    });

    const projection = await createVersionTwoProjection({ stages });
    const projectionCalls = vi.mocked(stages.projections).mock.calls;

    expect(projection).toEqual({
      outcome: "failed",
      error: settingsAbsent,
    });
    expect(projectionCalls).toEqual([]);
  });

  it("fails with the records' failure and projects nothing when the records cannot be read", async () => {
    const notes = createRepoPath("hone-records/notes.txt");
    assert(notes.outcome === "ok");
    const refused: RunLoadFailure = {
      context: "records",
      failure: {
        kind: "records-documents",
        refusals: [{ kind: "not-a-records-file", file: notes.value }],
      },
    };
    const tracked = createRepoPath(FILE_A);
    assert(tracked.outcome === "ok");
    const written = createRepoPath(WRITTEN_FILE);
    assert(written.outcome === "ok");
    const stages = createStubStages({
      tracked: tracked.value,
      written: written.value,
      overrides: {
        records: vi
          .fn<VersionTwoStages["records"]>()
          .mockReturnValue({ outcome: "failed", error: refused }),
      },
    });

    const projection = await createVersionTwoProjection({ stages });
    const projectionCalls = vi.mocked(stages.projections).mock.calls;

    expect(projection).toEqual({
      outcome: "failed",
      error: refused,
    });
    expect(projectionCalls).toEqual([]);
  });

  it("fails with the tree's failure and projects nothing when a declared config root holds no tracked file", async () => {
    const web = createRepoPath("packages/web");
    assert(web.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const untracked: RunLoadFailure = {
      context: "repository",
      failure: { kind: "config-root-untracked", root: web.value, settingsFile: settingsFile.value },
    };
    const tracked = createRepoPath(FILE_A);
    assert(tracked.outcome === "ok");
    const written = createRepoPath(WRITTEN_FILE);
    assert(written.outcome === "ok");
    const stages = createStubStages({
      tracked: tracked.value,
      written: written.value,
      overrides: {
        tree: vi
          .fn<VersionTwoStages["tree"]>()
          .mockReturnValue({ outcome: "failed", error: untracked }),
      },
    });

    const projection = await createVersionTwoProjection({ stages });
    const projectionCalls = vi.mocked(stages.projections).mock.calls;

    expect(projection).toEqual({
      outcome: "failed",
      error: untracked,
    });
    expect(projectionCalls).toEqual([]);
  });

  it("fails with the projection stage's failure", async () => {
    const failure: RunLoadFailure = {
      context: "engines",
      failure: {
        kind: "engine-failed",
        engine: "eslint",
        failures: [
          {
            kind: "tool-failed",
            detail: { kind: "unconverted", text: "ESLint could not produce a projection" },
          },
        ],
      },
    };
    const tracked = createRepoPath(FILE_A);
    assert(tracked.outcome === "ok");
    const written = createRepoPath(WRITTEN_FILE);
    assert(written.outcome === "ok");
    const stages = createStubStages({
      tracked: tracked.value,
      written: written.value,
      overrides: {
        projections: vi
          .fn<VersionTwoStages["projections"]>()
          .mockResolvedValue({ outcome: "failed", error: failure }),
      },
    });

    const projection = await createVersionTwoProjection({ stages });

    expect(projection).toEqual({
      outcome: "failed",
      error: failure,
    });
  });
});
