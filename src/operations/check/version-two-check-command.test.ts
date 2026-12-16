import { assert, describe, expect, it, vi } from "vitest";

import type { BaseReads } from "../../application/ports/base-reads.ts";
import type { NamedSettingsReading } from "../../application/run/settings/read-settings.ts";
import type { TouchedScope } from "../../application/run/touched-set/touched-scope.ts";
import type { VersionTwoStages } from "../../application/run/version-two-run.ts";
import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
import type { Check } from "../../domain/language-layer/symptom-catalogue.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { CheckForfeiture, OverrideStanding } from "../../domain/report/run-report.ts";
import type { RequestedBase } from "../../domain/repository/base-request.ts";
import type { CheckedTreeReading } from "../../domain/repository/checked-tree.ts";
import type { Commit } from "../../domain/repository/commit-types.ts";
import { createCommit } from "../../domain/repository/commit.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../domain/rule-set/edition-types.ts";
import type { ForfeitureAssessment } from "../../domain/settings/assessment.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import { runVersionTwoCheck } from "./version-two-check-command.ts";

const EMPTY_TREE: CheckedTreeReading = {
  tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
  nestedRepositories: [],
  unmatchedExcludes: [],
  fixtureFiles: [],
};

const EMPTY_CONTENT = createRuleContent<Check>({ catalogues: [] });

const SETTINGS_ABSENT: RunLoadFailure = {
  context: "shared",
  failure: { kind: "config-absent", repo: "/repo" },
};

const createCatalogueFailingStages = (): VersionTwoStages => ({
  catalogue: vi
    .fn<VersionTwoStages["catalogue"]>()
    .mockReturnValue({ outcome: "failed", error: SETTINGS_ABSENT }),
  settings: vi.fn<VersionTwoStages["settings"]>(),
  base: vi.fn<VersionTwoStages["base"]>(),
  reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue({
    records: vi.fn<BaseReads["records"]>(),
    renamed: vi.fn<BaseReads["renamed"]>(),
    changes: vi.fn<BaseReads["changes"]>(),
    comparability: vi.fn<BaseReads["comparability"]>(),
    changedFiles: vi.fn<BaseReads["changedFiles"]>(),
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

describe("runVersionTwoCheck", () => {
  it("gives the stages' load failure and runs no engine", async () => {
    const stages = createCatalogueFailingStages();

    const check = await runVersionTwoCheck({
      stages,
      requested: { kind: "given", base: { kind: "none" } },
      arguments: { forfeiture: undefined, reportOutput: undefined },
    });

    expect(check).toEqual({ outcome: "failed", error: SETTINGS_ABSENT });
    expect(stages.engines).not.toHaveBeenCalled();
  });
});

const createEmptyLedgerStages = (request: {
  readonly touched: VersionTwoStages["touched"];
  readonly configured: ForfeitureAssessment;
  readonly landingCommit: Commit;
}): VersionTwoStages => ({
  ...createCatalogueFailingStages(),
  base: () => ({
    outcome: "ok",
    value: {
      measured: "yes",
      commit: request.landingCommit,
      provenance: "in-history",
    },
  }),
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
  settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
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
      runSettings: { reportOutput: "full", assessment: { forfeiture: request.configured } },
      eslintConfigLookup: { lookup: "detected" },
      eslintProjectionKind: "mjs",
      target: undefined,
      conventions: DEFAULT_CONVENTIONS,
      content: EMPTY_CONTENT,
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
  tree: () => ({ outcome: "ok", value: EMPTY_TREE }),
  engines: async () => ({ outcome: "ok", value: [] }),
  touched: request.touched,
});

it("measures change for an explicitly requested comparison even when no debt is held", async () => {
  const landingCommit = createCommit("1234567890123456789012345678901234567890");
  assert(landingCommit.outcome === "ok");
  const touched = vi
    .fn<VersionTwoStages["touched"]>()
    .mockReturnValue({ measured: "yes", paths: new Set() });
  const stages = createEmptyLedgerStages({
    touched,
    configured: "elsewhere",
    landingCommit: landingCommit.value,
  });

  const run = await runVersionTwoCheck({
    stages,
    requested: {
      kind: "given",
      base: { kind: "commit", revision: "1234567890123456789012345678901234567890" },
    },
    arguments: { forfeiture: "no-new-findings", reportOutput: "counts" },
  });

  expect(run).toMatchObject({ outcome: "ok", value: { output: "counts" } });
  expect(stages.settings).toHaveBeenCalledTimes(1);
  expect(touched).toHaveBeenCalledWith(
    expect.objectContaining({
      scope: { forfeiture: "no-new-findings" },
    }),
  );
  expect(stages.reads).toHaveBeenCalledExactlyOnceWith({
    base: {
      measured: "yes",
      commit: landingCommit.value,
      provenance: "in-history",
    },
  });
});

it.each<{
  readonly name: string;
  readonly configured: ForfeitureAssessment;
  readonly forfeiture: ForfeitureAssessment | undefined;
  readonly requested: RequestedBase;
}>([
  {
    name: "configured, with no base revision",
    configured: "no-new-findings",
    forfeiture: undefined,
    requested: { kind: "given", base: { kind: "none" } },
  },
  {
    name: "configured, with a branch name",
    configured: "no-new-findings",
    forfeiture: undefined,
    requested: { kind: "given", base: { kind: "commit", revision: "origin/main" } },
  },
  {
    name: "requested, with an abbreviated SHA",
    configured: "this-run",
    forfeiture: "no-new-findings",
    requested: { kind: "given", base: { kind: "commit", revision: "1234567" } },
  },
])(
  "refuses no-new-findings $name, measuring nothing",
  async ({ configured, forfeiture, requested }) => {
    const landingCommit = createCommit("1234567890123456789012345678901234567890");
    assert(landingCommit.outcome === "ok");
    const touched = vi.fn<VersionTwoStages["touched"]>();
    const stages = createEmptyLedgerStages({
      touched,
      configured,
      landingCommit: landingCommit.value,
    });

    const run = await runVersionTwoCheck({
      stages,
      requested,
      arguments: { forfeiture, reportOutput: undefined },
    });

    expect(run).toEqual({
      outcome: "failed",
      error: { context: "settings", failure: { kind: "landing-revision-required" } },
    });
    expect(touched).not.toHaveBeenCalled();
  },
);

it("runs no-new-findings from the config file against a full landing SHA", async () => {
  const landingCommit = createCommit("1234567890123456789012345678901234567890");
  assert(landingCommit.outcome === "ok");
  const touched = vi
    .fn<VersionTwoStages["touched"]>()
    .mockReturnValue({ measured: "yes", paths: new Set() });
  const stages = createEmptyLedgerStages({
    touched,
    configured: "no-new-findings",
    landingCommit: landingCommit.value,
  });

  const run = await runVersionTwoCheck({
    stages,
    requested: {
      kind: "given",
      base: { kind: "commit", revision: "1234567890123456789012345678901234567890" },
    },
    arguments: { forfeiture: undefined, reportOutput: undefined },
  });

  expect(run).toMatchObject({ outcome: "ok" });
  expect(touched).toHaveBeenCalledWith(
    expect.objectContaining({
      scope: { forfeiture: "no-new-findings" },
    }),
  );
  expect(stages.reads).toHaveBeenCalledExactlyOnceWith({
    base: {
      measured: "yes",
      commit: landingCommit.value,
      provenance: "in-history",
    },
  });
});

const TARGETED_SETTINGS: NamedSettingsReading = {
  available: [],
  selection: {
    selected: [],
    notAdopted: [],
    notRun: [],
    excluded: [],
    eslintConfigRoots: [],
  },
  runSettings: { reportOutput: "full", assessment: { forfeiture: "no-new-findings" } },
  eslintConfigLookup: { lookup: "detected" },
  eslintProjectionKind: "mjs",
  target: "origin/main",
  conventions: DEFAULT_CONVENTIONS,
  content: EMPTY_CONTENT,
  notes: [],
};

it("plans no-new-findings against the target key's branch point when no option names a base", async () => {
  const landingCommit = createCommit("1234567890123456789012345678901234567890");
  assert(landingCommit.outcome === "ok");
  const touched = vi
    .fn<VersionTwoStages["touched"]>()
    .mockReturnValue({ measured: "yes", paths: new Set() });
  const ledger = createEmptyLedgerStages({
    touched,
    configured: "no-new-findings",
    landingCommit: landingCommit.value,
  });
  const stages: VersionTwoStages = {
    ...ledger,
    settings: vi
      .fn<VersionTwoStages["settings"]>()
      .mockReturnValue({ outcome: "ok", value: TARGETED_SETTINGS }),
    base: vi.fn<VersionTwoStages["base"]>().mockReturnValue({
      outcome: "ok",
      value: {
        measured: "yes",
        commit: landingCommit.value,
        provenance: "branch-point",
        target: "origin/main",
      },
    }),
  };

  const run = await runVersionTwoCheck({
    stages,
    requested: { kind: "configured", fallback: { kind: "none" } },
    arguments: { forfeiture: undefined, reportOutput: undefined },
  });

  assert(run.outcome === "ok");
  const [[measured]] = touched.mock.calls;
  const baseCalls = vi.mocked(stages.base).mock.calls;

  expect({
    request: run.value.request,
    base: baseCalls,
    scope: measured.scope,
  }).toEqual({
    request: { kind: "target", target: "origin/main" },
    base: [[{ request: { kind: "target", target: "origin/main" } }]],
    scope: { forfeiture: "no-new-findings" },
  });
});

const CAST_CHECK = {
  name: "cast-expressions",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  page: "claimed-type/cast-expressions.md",
  engines: [{ name: "eslint" }],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const createOverriddenSettings = (request: {
  readonly edition: Edition;
  readonly check: Check;
}): NamedSettingsReading => ({
  available: [request.check],
  selection: {
    selected: [
      {
        address: { ruleSet: TOOL_RULE_SET, check: "claimed-type#cast-expressions" },
        check: request.check,
        exceptions: "allowed",
        binding: {
          address: "claimed-type#cast-expressions",
          ruleSet: TOOL_RULE_SET,
          engine: "eslint",
          edition: request.edition,
          checkOptions: { kind: "none" },
          anchor: { kind: "file" },
          pieceRoot: "/install/pieces",
          settings: {},
          checkSettings: {},
        },
        editions: {
          declared: [request.edition],
          default: request.edition,
          latest: request.edition,
        },
        forfeiture: "this-run",
      },
    ],
    notAdopted: [],
    notRun: [],
    excluded: [],
    eslintConfigRoots: [],
  },
  runSettings: { reportOutput: "full", assessment: { forfeiture: "no-new-findings" } },
  eslintConfigLookup: { lookup: "detected" },
  eslintProjectionKind: "mjs",
  target: undefined,
  conventions: DEFAULT_CONVENTIONS,
  content: EMPTY_CONTENT,
  notes: [],
});

it.each<{
  readonly name: string;
  readonly forfeiture: ForfeitureAssessment | undefined;
  readonly scope: TouchedScope;
  readonly standing: OverrideStanding;
}>([
  {
    name: "replaces every check's override by the forfeiture the run names, listing each override as replaced",
    forfeiture: "elsewhere",
    scope: { forfeiture: "elsewhere" },
    standing: { standing: "replaced", by: "elsewhere" },
  },
  {
    name: "lists each override as replaced when the run names the forfeiture the override sets",
    forfeiture: "this-run",
    scope: { forfeiture: "this-run", measuring: "when-debt-held" },
    standing: { standing: "replaced", by: "this-run" },
  },
  {
    name: "keeps and applies each check's override when the run names no forfeiture",
    forfeiture: undefined,
    scope: { forfeiture: "this-run", measuring: "when-debt-held" },
    standing: { standing: "applied" },
  },
])("$name", async ({ forfeiture, scope, standing }) => {
  const landingCommit = createCommit("1234567890123456789012345678901234567890");
  assert(landingCommit.outcome === "ok");
  const edition = createEdition("1");
  assert(edition.outcome === "ok");
  const castExpressions = createClauseAddress("CD-2#cast-expressions");
  assert(castExpressions.outcome === "ok");
  const check: Check = { ...CAST_CHECK, clause: castExpressions.value };
  const forfeitures: readonly CheckForfeiture[] = [
    {
      check: {
        name: "cast-expressions",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
      },
      forfeiture: "this-run",
      ...standing,
    },
  ];
  const touched = vi
    .fn<VersionTwoStages["touched"]>()
    .mockReturnValue({ measured: "yes", paths: new Set() });
  const stages: VersionTwoStages = {
    ...createEmptyLedgerStages({
      touched,
      configured: "no-new-findings",
      landingCommit: landingCommit.value,
    }),
    settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
      outcome: "ok",
      value: createOverriddenSettings({ edition: edition.value, check }),
    }),
  };

  const run = await runVersionTwoCheck({
    stages,
    requested: {
      kind: "given",
      base: { kind: "commit", revision: "1234567890123456789012345678901234567890" },
    },
    arguments: { forfeiture, reportOutput: undefined },
  });

  expect(run).toMatchObject({ outcome: "ok", value: { report: { forfeitures } } });
  expect(touched).toHaveBeenCalledWith(expect.objectContaining({ scope }));
});
