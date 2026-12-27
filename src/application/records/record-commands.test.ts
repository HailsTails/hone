import { assert, describe, expect, it, vi } from "vitest";

import type {
  AttributedCheckException,
  CheckFinding,
  NamedGovernedRun,
} from "../../domain/finding/governance.ts";
import { createCheckEngines, createRuleContent } from "../../domain/language-layer/rule-content.ts";
import type {
  Case,
  Check,
  Engine,
  Principle,
  Recipe,
  Rule,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type { DebtCount, MiscountedDebt } from "../../domain/records/answering/debt-counts.ts";
import { createFindingCounts } from "../../domain/records/answering/finding-counts.ts";
import type { RecordedDebtEffects } from "../../domain/records/debt/recorded-debt-effects.ts";
import type {
  PlacedRecord,
  RecordPlace,
  RefusedRecord,
  StatedDebt,
  SymptomReach,
} from "../../domain/records/hone-records/hone-record.ts";
import type { RecordsDocument } from "../../domain/records/hone-records/records-edit.ts";
import type { WhyChain } from "../../domain/records/why-chain.ts";
import { createCommit } from "../../domain/repository/commit.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../domain/repository/repo-paths.ts";
import type { TouchedSet } from "../../domain/repository/touched-set.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/rule-set-facts.ts";
import type { AuthoriseRequest } from "../ports/authorising.ts";
import type { HeldRecords, RecordsSource } from "../ports/records/records-source.ts";
import type { RecordsStore } from "../ports/records/records-store.ts";
import { authorise, pruneDebt, type RecordDebtRequest, recordDebt } from "./record-commands.ts";

const CAUSAL_WHY_CHAIN: WhyChain = {
  whys: [
    {
      why: "Why does the audit refuse tracker ids in carve-out names?",
      because:
        "The audit's name matcher accepts only lowercase slugs, and tracker ids carry uppercase letters.",
      evidence: "tools/audit/name-matcher.ts:14",
    },
    {
      why: "Why does the name matcher accept only lowercase slugs?",
      because:
        "It was copied from the branch-name validator, which lowercases because git refs fold case on Windows.",
      evidence: "tools/git/branch-name.ts:8",
    },
    {
      why: "Why was the matcher copied from the branch-name validator?",
      because:
        "No shared slug type existed when the audit landed, so each tool wrote its own pattern.",
      evidence: "PR #212, merged 2026-07-02",
    },
    {
      why: "Why did no shared slug type exist when the audit landed?",
      because:
        "The values package that now holds RepoPath was split out two months after the audit.",
      evidence: "packages/values/package.json:3",
    },
    {
      why: "Why was the values package split out after the audit?",
      because:
        "The split waited on the monorepo move, which left older tools on their own patterns.",
      evidence: "docs/decisions/0007-monorepo.md:21",
    },
  ],
  rootCause:
    "Older tools still carry patterns written before the monorepo move gave them shared value types.",
  rootEvidence:
    "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:14 and no import from packages/values.",
  readback:
    "Older tools still carry pre-monorepo patterns, therefore the audit never adopted the shared slug type, therefore its matcher copied the branch-name validator's lowercase rule, therefore the audit refuses tracker ids in carve-out names.",
  owner: "capture 01a0b421",
};

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const AUDIT = "walker" as const;

const ESLINT = "eslint" as const;

const WALKER: Engine = { name: "walker" };

const ESLINT_ENGINE: Engine = { name: "eslint" };

const TESTS_ARE_OURS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "tests-are-ours",
  title: "Tests are ours",
};

const AT_A_BOUNDARY: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "external-behaviour-sits-at-a-boundary",
  title: "External behaviour sits at a boundary",
};

const ONE_PLACE_DECIDES: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "one-place-decides",
  title: "One place decides",
};

const PORTS_DECLARED_INSIDE: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "ports-declared-inside",
  title: "Ports declared inside",
  principle: AT_A_BOUNDARY,
  standing: "accepted",
};

const WRITTEN_OUT_ANSWERS: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "written-out-answers",
  title: "Written-out answers",
  principle: TESTS_ARE_OURS,
  standing: "accepted",
};

const DOER_OR_ORCHESTRATOR: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "doer-or-orchestrator",
  title: "Doer or orchestrator",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const DECLARED_NOT_ASSERTED: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "declared-not-asserted",
  title: "Declared, not asserted",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const NEEDS_THE_CURRENT_TIME: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "needs-the-current-time-a-random-value-a-new-id-or-an-outside-ordering",
  title: "Needs the current time, a random value, a new id or an outside ordering",
  standing: "accepted",
  owes: [{ kind: "principle", principle: AT_A_BOUNDARY }],
};

const DOES_ONE_JOB: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "does-one-job",
  title: "Does one job",
  standing: "accepted",
  owes: [{ kind: "principle", principle: ONE_PLACE_DECIDES }],
};

const GIVES_A_VALUE_ITS_TYPE: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "gives-a-value-its-type",
  title: "Gives a value its type",
  standing: "accepted",
  owes: [{ kind: "rule", rule: DECLARED_NOT_ASSERTED }],
};

const WORLD_VALUES_THROUGH_A_PORT: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "world-values-through-a-port",
  title: "World values through a port",
  standing: "accepted",
  reason: { text: "the world reaches a unit through a port", standing: "accepted" },
};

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

const DATE_USED_DIRECTLY: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "date-used-directly",
  title: "Date used directly",
  seen: "Any use of `Date` outside the places that handle dates.",
  mayIndicate: [
    {
      case: NEEDS_THE_CURRENT_TIME,
      points: [
        { kind: "rule", rule: PORTS_DECLARED_INSIDE },
        { kind: "rule", rule: WRITTEN_OUT_ANSWERS },
      ],
    },
    { case: DOES_ONE_JOB, points: [{ kind: "rule", rule: DOER_OR_ORCHESTRATOR }] },
  ],
  breachUsuallySits: "in the unit that should be passed the time, often a doer doing two jobs",
  recipes: [WORLD_VALUES_THROUGH_A_PORT],
  correctUses: [
    {
      situation: "correct use",
      kind: AUTHORISED_LOCATION,
      at: "on the clock adapter",
      binds: [],
    },
  ],
};

const CLAIMED_TYPE: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "claimed-type",
  title: "Claimed type",
  seen: "A cast.",
  mayIndicate: [
    {
      case: GIVES_A_VALUE_ITS_TYPE,
      situation: "or needs it narrower",
      points: [{ kind: "rule", rule: DECLARED_NOT_ASSERTED }],
    },
  ],
  breachUsuallySits: "at the producer",
  recipes: [],
  correctUses: [{ situation: "a schema proves the type", kind: AUTHORISED_LOCATION, binds: [] }],
};

const CLOCK_CHECK = {
  name: "clock-sources",
  symptom: DATE_USED_DIRECTLY,
  page: "date-used-directly/clock-sources.md",
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
} satisfies Check;

const CAST_CHECK = {
  name: "cast-expressions",
  symptom: CLAIMED_TYPE,
  page: "claimed-type/cast-expressions.md",
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
} satisfies Check;

const ORDER_FILE = "src/orders/charge-order.ts";

const NEW_FILE = "src/orders/refund-order.ts";

const TOUCHED_FILE = "src/adapters/stripe-webhook.ts";

const DEBT_FILE = "hone-records/debt/date-used-directly.json";

const AUTHORISED_FILE = "hone-records/authorised-locations/claimed-type.json";

const LOCATION_FILE = "hone-records/authorised-locations/date-used-directly.json";

const RECORDS_FOLDER = "hone-records";

const createClockFinding = (request: { readonly orderFile: RepoPath }): CheckFinding => ({
  ruleSet: TOOL_RULE_SET,
  check: "date-used-directly#clock-sources",
  mechanism: AUDIT,
  file: request.orderFile,
  anchor: { line: 14, column: 0 },
  snippet: "chargedAt",
});

const createUncataloguedFinding = (request: {
  readonly clockFinding: CheckFinding;
}): CheckFinding => ({
  ...request.clockFinding,
  check: "unknown-symptom#nowhere",
});

const OK = { outcome: "ok", value: undefined } as const;

const createClockEntry = (request: { readonly orderFile: RepoPath }) => ({
  answers: "date-used-directly#clock-sources",
  file: request.orderFile,
  findings: 1,
});

const createDebtDocument = (request: { readonly debtFile: RepoPath }): RecordsDocument => ({
  file: request.debtFile,
  entries: [{ kind: "read", place: { file: request.debtFile, index: 0 } }],
});

const createPairedDebtDocument = (request: { readonly debtFile: RepoPath }): RecordsDocument => ({
  file: request.debtFile,
  entries: [
    { kind: "read", place: { file: request.debtFile, index: 0 } },
    { kind: "read", place: { file: request.debtFile, index: 1 } },
  ],
});

const createReportFixtures = () => {
  const reportCatalogue: SymptomCatalogue = {
    principles: [TESTS_ARE_OURS, AT_A_BOUNDARY, ONE_PLACE_DECIDES],
    rules: [
      PORTS_DECLARED_INSIDE,
      WRITTEN_OUT_ANSWERS,
      DOER_OR_ORCHESTRATOR,
      DECLARED_NOT_ASSERTED,
    ],
    cases: [NEEDS_THE_CURRENT_TIME, DOES_ONE_JOB, GIVES_A_VALUE_ITS_TYPE],
    recipes: [WORLD_VALUES_THROUGH_A_PORT],
    recordKinds: [AUTHORISED_LOCATION, DEBT],
    symptoms: [DATE_USED_DIRECTLY, CLAIMED_TYPE],
    reviewOnlyChecks: [],
    checks: [CLOCK_CHECK, CAST_CHECK],
    namedBans: [],
  };

  return { reportCatalogue };
};

const createHeldClockDebt = (request: {
  readonly debtFile: RepoPath;
  readonly orderFile: RepoPath;
}): { readonly place: RecordPlace; readonly record: StatedDebt } => ({
  place: { file: request.debtFile, index: 0 },
  record: {
    kind: "debt",
    symptom: DATE_USED_DIRECTLY,
    reach: { reaches: "one-check", check: CLOCK_CHECK },
    file: request.orderFile,
    holding: { held: "stated" },
  },
});

const CLOCK_ANSWERED_ONCE: Pick<DebtCount, "answered" | "checks"> = {
  answered: 1,
  checks: [{ check: "date-used-directly#clock-sources", answered: 1 }],
};

const NO_EFFECTS: RecordedDebtEffects = {
  outcomes: [],
  recounted: [],
  increased: [],
};

const createWholeClockCount = (request: {
  readonly debtFile: RepoPath;
  readonly orderFile: RepoPath;
}): DebtCount => ({
  place: { file: request.debtFile, index: 0 },
  debt: {
    kind: "debt",
    symptom: DATE_USED_DIRECTLY,
    reach: { reaches: "whole-symptom" },
    file: request.orderFile,
    note: "inherited",
    holding: { held: "stated" },
  },
  answered: 1,
  checks: [{ check: "date-used-directly#clock-sources", answered: 1 }],
});

const createWholeClockReplaced = (request: {
  readonly wholeClockCount: Pick<DebtCount, "place" | "debt">;
}) => ({
  place: request.wholeClockCount.place,
  debt: request.wholeClockCount.debt,
  checks: [{ check: "date-used-directly#clock-sources", findings: 1 }],
});

const createClockSourcesAddition = (request: {
  readonly debtFile: RepoPath;
  readonly orderFile: RepoPath;
}) => ({
  file: request.debtFile,
  record: {
    kind: "debt",
    answers: "date-used-directly#clock-sources",
    file: request.orderFile,
    findings: 1,
    note: "inherited",
  },
});

const createStore = () => {
  const apply = vi.fn<RecordsStore["apply"]>().mockReturnValue(OK);
  return { apply, store: { apply } };
};

const createReading = (request: {
  readonly records: readonly PlacedRecord[];
  readonly refused: readonly RefusedRecord[];
}): ReturnType<HeldRecords["mapDocumentsToReading"]> => ({
  outcome: "ok",
  value: {
    records: request.records,
    refused: request.refused,
    notes: [],
    base: { measured: "no", base: { state: "not-given" } },
  },
});

const createSource = (request: { readonly documents: readonly RecordsDocument[] }) => {
  const mapEditToWritten = vi
    .fn<HeldRecords["mapEditToWritten"]>()
    .mockReturnValue({ outcome: "ok", value: { write: [], remove: [] } });
  const mapDocumentsToReading = vi
    .fn<HeldRecords["mapDocumentsToReading"]>()
    .mockReturnValue(createReading({ records: [], refused: [] }));
  const read = vi.fn<RecordsSource["read"]>().mockReturnValue({
    outcome: "ok",
    value: { documents: request.documents, mapDocumentsToReading, mapEditToWritten },
  });
  return { source: { read }, mapEditToWritten, mapDocumentsToReading };
};

const NOTHING_CHANGED: TouchedSet = { measured: "yes", paths: new Set() };

const createNewAndWebhookChanged = (request: {
  readonly touchedFile: RepoPath;
  readonly newFile: RepoPath;
}): TouchedSet => ({
  measured: "yes",
  paths: new Set([request.touchedFile, request.newFile]),
});

const LEFT_TO_ANOTHER_RUN: TouchedSet = { measured: "elsewhere" };

const UNMEASURED: TouchedSet = {
  measured: "no",
  base: {
    state: "git-failed",
    revision: "origin/main",
    failure: {
      kind: "git-failed",
      command: "git diff",
      fault: { kind: "parser-text", parser: "git", text: "bad revision" },
    },
  },
};

const MISCOUNTED = { reason: "miscounted", measured: "every-check" } satisfies Pick<
  MiscountedDebt,
  "reason" | "measured"
>;

const RECOUNT_FILES = {
  orderFile: ORDER_FILE,
  newFile: NEW_FILE,
  touchedFile: TOUCHED_FILE,
  debtFile: DEBT_FILE,
};

const RECORD_FILES = { orderFile: ORDER_FILE, debtFile: DEBT_FILE, recordsFolder: RECORDS_FOLDER };

describe("hone record-debt over a run's unanswered findings", () => {
  const walkerRun: NamedGovernedRun = {
    mechanism: AUDIT,
    nativeExceptions: [],
    coverableKinds: [],
    unprojectedFolders: [],
  };
  const createRequest = (input: {
    readonly finding: CheckFinding;
  }): Omit<RecordDebtRequest, "engines"> => ({
    report: {
      findings: [input.finding],
      answered: [],
      unrecorded: [],
      refused: [],
      debtCounts: [],
      debtFindingCounts: createFindingCounts({ findings: [input.finding] }),
    },
    runs: [walkerRun, { ...walkerRun, mechanism: ESLINT }],
    records: [],
    touched: NOTHING_CHANGED,
    totals: [],
    moved: [],
    leave: [],
  });

  const createRepointingDebt = (input: {
    readonly reportCatalogue: SymptomCatalogue;
    readonly orderFile: RepoPath;
    readonly debtFile: RepoPath;
    readonly recordsFolder: RepoPath;
    readonly moved: RepoPath;
  }) => {
    const { orderFile, debtFile, moved } = input;
    const heldClockDebt = createHeldClockDebt({ debtFile, orderFile });
    const request = createRequest({ finding: createClockFinding({ orderFile }) });
    const { apply, store } = createStore();
    const { source, mapEditToWritten } = createSource({
      documents: [createPairedDebtDocument({ debtFile })],
    });
    const debtRequest = {
      ports: { recordsFolder: input.recordsFolder, source, store },
      run: {
        engines: createCheckEngines({ catalogues: [input.reportCatalogue] }),
        ...request,
        records: [heldClockDebt],
        report: { ...request.report, findings: [] },
        moved: [
          { place: { file: debtFile, index: 0 }, file: moved },
          { place: { file: debtFile, index: 1 }, file: moved },
        ],
      },
    };
    return { debtRequest, mapEditToWritten, apply };
  };

  const createInlineDisableDebt = (input: {
    readonly reportCatalogue: SymptomCatalogue;
    readonly orderFile: RepoPath;
    readonly debtFile: RepoPath;
    readonly recordsFolder: RepoPath;
  }) => {
    const { orderFile } = input;
    const clockFinding = createClockFinding({ orderFile });
    const clockDebtEntry = createClockEntry({ orderFile });
    const request = createRequest({ finding: clockFinding });
    const { source, mapEditToWritten } = createSource({ documents: [] });
    const disable: AttributedCheckException = {
      ruleSet: TOOL_RULE_SET,
      kind: "inline-disable",
      mechanism: AUDIT,
      check: "date-used-directly#clock-sources",
      file: orderFile,
      line: 20,
      text: "// hone-disable-next-line date-used-directly#clock-sources",
      reach: "one-check",
      extent: "lines",
    };
    const debtRequest = {
      ports: {
        recordsFolder: input.recordsFolder,
        source,
        store: createStore().store,
      },
      run: {
        engines: createCheckEngines({ catalogues: [input.reportCatalogue] }),
        ...request,
        report: {
          ...request.report,
          unrecorded: [disable],
          debtFindingCounts: createFindingCounts({ findings: [clockFinding, disable] }),
        },
        runs: [{ ...walkerRun, coverableKinds: ["inline-disable"] }],
      } satisfies RecordDebtRequest,
    };
    return { debtRequest, mapEditToWritten, clockDebtEntry };
  };

  it("reports a missing engine run without writing debt", () => {
    const { reportCatalogue } = createReportFixtures();
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const clockFinding = createClockFinding({ orderFile: orderFile.value });
    const request = createRequest({ finding: clockFinding });
    const { apply, store } = createStore();
    const { source, mapEditToWritten } = createSource({ documents: [] });

    const recorded = recordDebt({
      ports: {
        recordsFolder: recordsFolder.value,
        source,
        store,
      },
      run: { engines: createCheckEngines({ catalogues: [reportCatalogue] }), ...request, runs: [] },
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        outcomes: [
          {
            address: "date-used-directly#clock-sources",
            file: ORDER_FILE,
            effect: "unrecordable",
            because: { kind: "no-run" },
          },
        ],
        recounted: [],
        increased: [],
      },
    });
    expect(mapEditToWritten).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it("writes one debt record under hone-records/debt for the symptom and check, storing the edit as the records folder writes it", () => {
    const { reportCatalogue } = createReportFixtures();
    const repoPaths = RECORD_FILES;
    assert(areRepoPaths(repoPaths));
    const { orderFile, debtFile, recordsFolder } = repoPaths;
    const clockFinding = createClockFinding({ orderFile });
    const clockDebtEntry = createClockEntry({ orderFile });
    const request = createRequest({ finding: clockFinding });
    const { apply, store } = createStore();
    const { source, mapEditToWritten } = createSource({ documents: [] });
    const written = { write: [{ file: debtFile, document: "as written" }], remove: [] };
    mapEditToWritten.mockReturnValue({ outcome: "ok", value: written });

    const recorded = recordDebt({
      ports: { recordsFolder, source, store },
      run: { ...request, engines: createCheckEngines({ catalogues: [reportCatalogue] }) },
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        outcomes: [
          {
            ruleSet: TOOL_RULE_SET,
            address: "date-used-directly#clock-sources",
            file: ORDER_FILE,
            effect: "recorded",
            findings: 1,
          },
        ],
        recounted: [],
        increased: [],
      },
    });
    expect(mapEditToWritten).toHaveBeenCalledWith({
      edit: {
        write: [
          {
            file: DEBT_FILE,
            entries: [{ kind: "added", record: { kind: "debt", ...clockDebtEntry } }],
          },
        ],
        remove: [],
        removed: [],
      },
    });
    expect(apply).toHaveBeenCalledWith({ edit: written });
  });

  it("writes the debt record under the records folder the ports carry", () => {
    const { reportCatalogue } = createReportFixtures();
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const clockFinding = createClockFinding({ orderFile: orderFile.value });
    const clockDebtEntry = createClockEntry({ orderFile: orderFile.value });
    const request = createRequest({ finding: clockFinding });
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const { store } = createStore();
    const { source, mapEditToWritten } = createSource({ documents: [] });

    recordDebt({
      ports: { recordsFolder: recordsFolder.value, source, store },
      run: { ...request, engines: createCheckEngines({ catalogues: [reportCatalogue] }) },
    });

    expect(mapEditToWritten.mock.calls).toEqual([
      [
        {
          edit: {
            write: [
              {
                file: "config/records/debt/date-used-directly.json",
                entries: [{ kind: "added", record: { kind: "debt", ...clockDebtEntry } }],
              },
            ],
            remove: [],
            removed: [],
          },
        },
      ],
    ]);
  });

  it("repoints each record the run found held at a moved path, with no finding to record, recounting and adding nothing beside them", () => {
    const { reportCatalogue } = createReportFixtures();
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const moved = createRepoPath("src/charges/charge-order.ts");
    assert(moved.outcome === "ok");
    const { debtRequest, mapEditToWritten } = createRepointingDebt({
      reportCatalogue,
      orderFile: orderFile.value,
      debtFile: debtFile.value,
      recordsFolder: recordsFolder.value,
      moved: moved.value,
    });

    const recorded = recordDebt(debtRequest);

    expect({ recorded, edits: mapEditToWritten.mock.calls }).toEqual({
      recorded: { outcome: "ok", value: NO_EFFECTS },
      edits: [
        [
          {
            edit: {
              write: [
                {
                  file: DEBT_FILE,
                  entries: [
                    { kind: "read", place: { file: DEBT_FILE, index: 0 }, file: moved.value },
                    { kind: "read", place: { file: DEBT_FILE, index: 1 }, file: moved.value },
                  ],
                },
              ],
              remove: [],
              removed: [],
            },
          },
        ],
      ],
    });
  });

  it("stores the written edit of the repointed records once", () => {
    const { reportCatalogue } = createReportFixtures();
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const moved = createRepoPath("src/charges/charge-order.ts");
    assert(moved.outcome === "ok");
    const { debtRequest, mapEditToWritten, apply } = createRepointingDebt({
      reportCatalogue,
      orderFile: orderFile.value,
      debtFile: debtFile.value,
      recordsFolder: recordsFolder.value,
      moved: moved.value,
    });
    const written = { write: [{ file: debtFile.value, document: "as written" }], remove: [] };
    mapEditToWritten.mockReturnValue({ outcome: "ok", value: written });

    recordDebt(debtRequest);

    expect(apply.mock.calls).toEqual([[{ edit: written }]]);
  });

  it("lowers each count above what the run answers, with no new finding to record, writing the recounted document", () => {
    const { reportCatalogue } = createReportFixtures();
    const repoPaths = RECORD_FILES;
    assert(areRepoPaths(repoPaths));
    const { orderFile, debtFile, recordsFolder } = repoPaths;
    const clockFinding = createClockFinding({ orderFile });
    const heldClockDebt = createHeldClockDebt({ debtFile, orderFile });
    const request = createRequest({ finding: clockFinding });
    const { apply, store } = createStore();
    const { source, mapEditToWritten } = createSource({
      documents: [createDebtDocument({ debtFile })],
    });
    const written = { write: [{ file: debtFile, document: "as written" }], remove: [] };
    mapEditToWritten.mockReturnValue({ outcome: "ok", value: written });
    const { place } = heldClockDebt;
    const debt: StatedDebt = { ...heldClockDebt.record, findings: 3 };

    const recorded = recordDebt({
      ports: { recordsFolder, source, store },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
        ...request,
        records: [{ place, record: debt }],
        report: {
          ...request.report,
          findings: [],
          debtCounts: [{ place, debt, ...CLOCK_ANSWERED_ONCE }],
        },
      },
    });

    expect({ recorded, edits: mapEditToWritten.mock.calls, stored: apply.mock.calls }).toEqual({
      recorded: {
        outcome: "ok",
        value: { ...NO_EFFECTS, recounted: [{ place, debt, findings: 1 }] },
      },
      edits: [
        [
          {
            edit: {
              write: [{ file: debtFile, entries: [{ kind: "read", place, findings: 1 }] }],
              remove: [],
              removed: [],
            },
          },
        ],
      ],
      stored: [[{ edit: written }]],
    });
  });

  it("raises a count on a touched file to what the run answers", () => {
    const { reportCatalogue } = createReportFixtures();
    const repoPaths = RECORD_FILES;
    assert(areRepoPaths(repoPaths));
    const { orderFile, debtFile, recordsFolder } = repoPaths;
    const clockFinding = createClockFinding({ orderFile });
    const request = createRequest({ finding: clockFinding });
    const { apply, store } = createStore();
    const { source, mapEditToWritten } = createSource({
      documents: [createDebtDocument({ debtFile })],
    });
    const heldClockDebt = createHeldClockDebt({
      debtFile,
      orderFile,
    });
    const { place } = heldClockDebt;
    const debt: StatedDebt = { ...heldClockDebt.record, findings: 1 };

    const recorded = recordDebt({
      ports: { recordsFolder, source, store },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
        ...request,
        records: [{ place, record: debt }],
        report: {
          ...request.report,
          findings: [],
          debtCounts: [
            { place, debt, answered: 4, checks: [{ check: clockFinding.check, answered: 4 }] },
          ],
        },
        touched: { measured: "yes", paths: new Set([orderFile]) },
      },
    });

    expect({
      recorded,
      edits: mapEditToWritten.mock.calls,
      stored: apply.mock.calls.length,
    }).toEqual({
      recorded: {
        outcome: "ok",
        value: { ...NO_EFFECTS, recounted: [{ place, debt, findings: 4 }] },
      },
      edits: [
        [
          {
            edit: {
              write: [{ file: debtFile, entries: [{ kind: "read", place, findings: 4 }] }],
              remove: [],
              removed: [],
            },
          },
        ],
      ],
      stored: 1,
    });
  });

  it("counts new debt by the run's count of findings debt answers on its check and file, which can exceed its unanswered findings", () => {
    const { reportCatalogue } = createReportFixtures();
    const repoPaths = RECORD_FILES;
    assert(areRepoPaths(repoPaths));
    const { orderFile, debtFile, recordsFolder } = repoPaths;
    const clockFinding = createClockFinding({ orderFile });
    const clockDebtEntry = createClockEntry({ orderFile });
    const request = createRequest({ finding: clockFinding });
    const { store } = createStore();
    const { source, mapEditToWritten } = createSource({ documents: [] });
    const secondClock: CheckFinding = { ...clockFinding, anchor: { line: 30, column: 2 } };

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        source,
        store,
      },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
        ...request,
        report: {
          ...request.report,
          debtFindingCounts: createFindingCounts({ findings: [clockFinding, secondClock] }),
        },
      },
    });

    expect({ recorded, edits: mapEditToWritten.mock.calls }).toEqual({
      recorded: {
        outcome: "ok",
        value: {
          outcomes: [
            {
              ruleSet: TOOL_RULE_SET,
              address: "date-used-directly#clock-sources",
              file: ORDER_FILE,
              effect: "recorded",
              findings: 2,
            },
          ],
          recounted: [],
          increased: [],
        },
      },
      edits: [
        [
          {
            edit: {
              write: [
                {
                  file: debtFile,
                  entries: [
                    { kind: "added", record: { kind: "debt", ...clockDebtEntry, findings: 2 } },
                  ],
                },
              ],
              remove: [],
              removed: [],
            },
          },
        ],
      ],
    });
  });

  it("records debt for a finding answered only beside debt, by a carried authorised location bound to an outside party, so the count matches what the comparison observes", () => {
    const { reportCatalogue } = createReportFixtures();
    const repoPaths = { ...RECORD_FILES, locationFile: LOCATION_FILE };
    assert(areRepoPaths(repoPaths));
    const { orderFile, recordsFolder, locationFile } = repoPaths;
    const clockFinding = createClockFinding({ orderFile });
    const request = createRequest({ finding: clockFinding });
    const carriedLocation: PlacedRecord = {
      place: { file: locationFile, index: 0 },
      record: {
        kind: "authorised-location",
        symptom: DATE_USED_DIRECTLY,
        reach: { reaches: "one-check", check: CLOCK_CHECK },
        file: orderFile,
        holding: {
          held: "carried",
          binding: { "outside-party": { kind: "package", dependency: "luxon" } },
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    };
    const answered = [{ finding: clockFinding, by: [carriedLocation] }];

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        source: createSource({ documents: [] }).source,
        store: createStore().store,
      },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
        ...request,
        report: { ...request.report, findings: [], answered },
      },
    });

    assert(recorded.outcome === "ok");
    expect(recorded.value).toEqual({
      outcomes: [
        {
          ruleSet: TOOL_RULE_SET,
          address: "date-used-directly#clock-sources",
          file: ORDER_FILE,
          effect: "recorded",
          findings: 1,
        },
      ],
      recounted: [],
      increased: [],
    });
  });

  it("writes the run's count, which counts the inline disable the record will hold beside the finding", () => {
    const { reportCatalogue } = createReportFixtures();
    const repoPaths = RECORD_FILES;
    assert(areRepoPaths(repoPaths));
    const { orderFile, debtFile, recordsFolder } = repoPaths;
    const { debtRequest } = createInlineDisableDebt({
      reportCatalogue,
      orderFile,
      debtFile,
      recordsFolder,
    });

    const recorded = recordDebt(debtRequest);

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        ...NO_EFFECTS,
        outcomes: [
          {
            ruleSet: TOOL_RULE_SET,
            address: "date-used-directly#clock-sources",
            file: ORDER_FILE,
            effect: "recorded",
            findings: 2,
          },
        ],
      },
    });
  });

  it("adds the record with the run's count, which counts the inline disable", () => {
    const { reportCatalogue } = createReportFixtures();
    const repoPaths = RECORD_FILES;
    assert(areRepoPaths(repoPaths));
    const { orderFile, debtFile, recordsFolder } = repoPaths;
    const { debtRequest, mapEditToWritten, clockDebtEntry } = createInlineDisableDebt({
      reportCatalogue,
      orderFile,
      debtFile,
      recordsFolder,
    });

    recordDebt(debtRequest);

    expect(mapEditToWritten.mock.calls).toEqual([
      [
        {
          edit: {
            write: [
              {
                file: DEBT_FILE,
                entries: [
                  { kind: "added", record: { kind: "debt", ...clockDebtEntry, findings: 2 } },
                ],
              },
            ],
            remove: [],
            removed: [],
          },
        },
      ],
    ]);
  });

  it("fails with the records-folder failure when the symptom's name cannot name a records file", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const clockFinding = createClockFinding({ orderFile: orderFile.value });
    const request = createRequest({ finding: clockFinding });
    const unnameable: Symptom = { ...DATE_USED_DIRECTLY, name: "Not A Name" };

    const recorded = recordDebt({
      ports: {
        recordsFolder: recordsFolder.value,
        source: createSource({ documents: [] }).source,
        store: createStore().store,
      },
      run: {
        engines: createCheckEngines({
          catalogues: [{ checks: [{ ...CLOCK_CHECK, symptom: unnameable }, CAST_CHECK] }],
        }),
        ...request,
        report: {
          ...request.report,
          findings: [{ ...clockFinding, check: "Not A Name#clock-sources" }],
          debtFindingCounts: createFindingCounts({
            findings: [{ ...clockFinding, check: "Not A Name#clock-sources" }],
          }),
        },
      },
    });

    expect(recorded).toEqual({
      outcome: "failed",
      error: {
        kind: "records-folder",
        failure: { kind: "not-a-records-name", folder: "hone-records/debt", name: "Not A Name" },
      },
    });
  });

  it("writes a team check's debt under its rule set's debt folder", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const clockFinding = createClockFinding({ orderFile: orderFile.value });
    const clockDebtEntry = createClockEntry({ orderFile: orderFile.value });
    const request = createRequest({ finding: clockFinding });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamSymptom: Symptom = { ...DATE_USED_DIRECTLY, ruleSet: acme };
    const { source, mapEditToWritten } = createSource({ documents: [] });

    const recorded = recordDebt({
      ports: {
        recordsFolder: recordsFolder.value,
        source,
        store: createStore().store,
      },
      run: {
        engines: createCheckEngines({
          catalogues: [{ checks: [{ ...CLOCK_CHECK, symptom: teamSymptom }, CAST_CHECK] }],
        }),
        ...request,
        report: {
          ...request.report,
          findings: [{ ...clockFinding, ruleSet: acme }],
          debtFindingCounts: createFindingCounts({ findings: [clockFinding] }),
        },
      },
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        outcomes: [
          {
            ruleSet: acme,
            address: "date-used-directly#clock-sources",
            file: ORDER_FILE,
            effect: "recorded",
            findings: 1,
          },
        ],
        recounted: [],
        increased: [],
      },
    });
    expect(mapEditToWritten).toHaveBeenCalledWith({
      edit: {
        write: [
          {
            file: "hone-records/acme/debt/date-used-directly.json",
            entries: [{ kind: "added", record: { kind: "debt", ...clockDebtEntry } }],
          },
        ],
        remove: [],
        removed: [],
      },
    });
  });

  it("prints a nested configuration result without writing debt the projection cannot apply", () => {
    const { reportCatalogue } = createReportFixtures();
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const folder = createRepoPath("src/orders");
    assert(folder.outcome === "ok");
    const selectionFolder = createRepoPath("src");
    assert(selectionFolder.outcome === "ok");
    const clockFinding = createClockFinding({ orderFile: orderFile.value });
    const request = createRequest({ finding: clockFinding });
    const { apply, store } = createStore();
    const unprojected = { folder: folder.value, selectionFolder: selectionFolder.value };

    const recorded = recordDebt({
      ports: {
        recordsFolder: recordsFolder.value,
        source: createSource({ documents: [] }).source,
        store,
      },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
        ...request,
        runs: [
          {
            mechanism: clockFinding.mechanism,
            nativeExceptions: [],
            coverableKinds: [],
            unprojectedFolders: [unprojected],
          },
        ],
      },
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        outcomes: [
          {
            ruleSet: TOOL_RULE_SET,
            address: clockFinding.check,
            file: ORDER_FILE,
            effect: "nested-configuration",
            mechanism: clockFinding.mechanism,
            ...unprojected,
          },
        ],
        recounted: [],
        increased: [],
      },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("writes nothing beside carried debt the run refused as changed since its base, leaving the refusal for the person to settle", () => {
    const { reportCatalogue } = createReportFixtures();
    const repoPaths = RECORD_FILES;
    assert(areRepoPaths(repoPaths));
    const { orderFile, debtFile, recordsFolder } = repoPaths;
    const clockFinding = createClockFinding({ orderFile });
    const heldClockDebt = createHeldClockDebt({
      debtFile,
      orderFile,
    });
    const request = createRequest({ finding: clockFinding });
    const { apply, store } = createStore();

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        source: createSource({ documents: [createDebtDocument({ debtFile })] }).source,
        store,
      },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
        ...request,
        report: {
          ...request.report,
          refused: [
            {
              place: heldClockDebt.place,
              refusals: [{ kind: "carried-changed-since-base" }],
              written: heldClockDebt.record,
            },
          ],
        },
      },
    });

    expect({ recorded, applied: apply.mock.calls }).toEqual({
      recorded: {
        outcome: "ok",
        value: {
          outcomes: [
            {
              ruleSet: TOOL_RULE_SET,
              address: "date-used-directly#clock-sources",
              file: ORDER_FILE,
              effect: "already-recorded",
              heldIn: DEBT_FILE,
            },
          ],
          recounted: [],
          increased: [],
        },
      },
      applied: [],
    });
  });

  it("writes nothing the second time, when the first run's records are held", () => {
    const { reportCatalogue } = createReportFixtures();
    const repoPaths = RECORD_FILES;
    assert(areRepoPaths(repoPaths));
    const { orderFile, debtFile, recordsFolder } = repoPaths;
    const clockFinding = createClockFinding({ orderFile });
    const heldClockDebt = createHeldClockDebt({
      debtFile,
      orderFile,
    });
    const request = createRequest({ finding: clockFinding });
    const { apply, store } = createStore();

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        source: createSource({ documents: [createDebtDocument({ debtFile })] }).source,
        store,
      },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
        ...request,
        records: [heldClockDebt],
      },
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        outcomes: [
          {
            ruleSet: TOOL_RULE_SET,
            address: "date-used-directly#clock-sources",
            file: ORDER_FILE,
            effect: "already-recorded",
            heldIn: DEBT_FILE,
          },
        ],
        recounted: [],
        increased: [],
      },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("names each check whose total across the changed files grew past landing under no-new-findings, writing nothing, when debt answers every finding", () => {
    const { reportCatalogue } = createReportFixtures();
    const repoPaths = { orderFile: ORDER_FILE, recordsFolder: RECORDS_FOLDER };
    assert(areRepoPaths(repoPaths));
    const { orderFile, recordsFolder } = repoPaths;
    const clockFinding = createClockFinding({ orderFile });
    const request = createRequest({ finding: clockFinding });
    const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landingRevisionCommit.outcome === "ok");
    const { apply, store } = createStore();
    const run: RecordDebtRequest = {
      ...request,
      engines: createCheckEngines({ catalogues: [reportCatalogue] }),
      report: { ...request.report, findings: [] },
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([orderFile]),
        landingRevision: landingRevisionCommit.value,
      },
      totals: [
        {
          check: "date-used-directly#clock-sources",
          landing: 4,
          observed: 5,
          files: [orderFile],
        },
        {
          check: "claimed-type#cast-expressions",
          landing: 2,
          observed: 2,
          files: [orderFile],
        },
      ],
    };

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        source: createSource({ documents: [] }).source,
        store,
      },
      run,
    });

    expect({ recorded, stored: apply.mock.calls }).toEqual({
      recorded: {
        outcome: "ok",
        value: {
          outcomes: [],
          recounted: [],
          increased: [
            {
              check: "date-used-directly#clock-sources",
              files: [ORDER_FILE],
              ceiling: 4,
              observed: 5,
            },
          ],
        },
      },
      stored: [],
    });
  });

  const createChangedFileDebt = (input: {
    readonly newFile: RepoPath;
    readonly touchedFile: RepoPath;
    readonly recordsFolder: RepoPath;
    readonly touched: (request: {
      readonly touchedFile: RepoPath;
      readonly newFile: RepoPath;
    }) => TouchedSet;
  }) => {
    const { reportCatalogue } = createReportFixtures();
    const touchedFinding: CheckFinding = {
      ruleSet: TOOL_RULE_SET,
      check: "claimed-type#cast-expressions",
      mechanism: ESLINT,
      file: input.touchedFile,
      anchor: { line: 4, column: 9 },
      snippet: "body as Event",
    };
    const { apply, store } = createStore();
    const { source, mapEditToWritten } = createSource({ documents: [] });
    const debtRequest = {
      ports: { recordsFolder: input.recordsFolder, source, store },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
        ...createRequest({ finding: touchedFinding }),
        touched: input.touched(input),
      },
    };
    return { debtRequest, mapEditToWritten, apply };
  };

  const CHANGE_FILES = {
    newFile: NEW_FILE,
    touchedFile: TOUCHED_FILE,
    recordsFolder: RECORDS_FOLDER,
    debtFile: "hone-records/debt/claimed-type.json",
  };

  const CHANGE_ASSESSMENTS: readonly {
    readonly assessed: string;
    readonly touched: Parameters<typeof createChangedFileDebt>[0]["touched"];
  }[] = [
    { assessed: "this run assesses forfeiture", touched: createNewAndWebhookChanged },
    { assessed: "another run assesses forfeiture", touched: () => LEFT_TO_ANOTHER_RUN },
    {
      assessed: "no base was given",
      touched: () => ({ measured: "no", base: { state: "not-given" } }),
    },
  ];

  it.each(CHANGE_ASSESSMENTS)(
    "records debt on a file the change changed when $assessed, leaving forfeiture to the check",
    ({ touched }) => {
      assert(areRepoPaths(CHANGE_FILES));
      const { debtRequest } = createChangedFileDebt({ ...CHANGE_FILES, touched });

      const recorded = recordDebt(debtRequest);

      expect(recorded).toEqual({
        outcome: "ok",
        value: {
          outcomes: [
            {
              ruleSet: TOOL_RULE_SET,
              address: "claimed-type#cast-expressions",
              file: TOUCHED_FILE,
              effect: "recorded",
              findings: 1,
            },
          ],
          recounted: [],
          increased: [],
        },
      });
    },
  );

  it.each(CHANGE_ASSESSMENTS)("writes and stores that debt when $assessed", ({ touched }) => {
    assert(areRepoPaths(CHANGE_FILES));
    const { debtFile } = CHANGE_FILES;
    const { debtRequest, mapEditToWritten, apply } = createChangedFileDebt({
      ...CHANGE_FILES,
      touched,
    });
    const written = { write: [{ file: debtFile, document: "as written" }], remove: [] };
    mapEditToWritten.mockReturnValue({ outcome: "ok", value: written });

    recordDebt(debtRequest);

    expect({ edits: mapEditToWritten.mock.calls, stored: apply.mock.calls }).toEqual({
      edits: [
        [
          {
            edit: {
              write: [
                {
                  file: debtFile,
                  entries: [
                    {
                      kind: "added",
                      record: {
                        kind: "debt",
                        answers: "claimed-type#cast-expressions",
                        file: TOUCHED_FILE,
                        findings: 1,
                      },
                    },
                  ],
                },
              ],
              remove: [],
              removed: [],
            },
          },
        ],
      ],
      stored: [[{ edit: written }]],
    });
  });

  it("gives a line to a finding it cannot record debt for, and records the others", () => {
    const { reportCatalogue } = createReportFixtures();
    const repoPaths = RECORD_FILES;
    assert(areRepoPaths(repoPaths));
    const { orderFile, recordsFolder } = repoPaths;
    const clockFinding = createClockFinding({ orderFile });
    const uncataloguedFinding = createUncataloguedFinding({ clockFinding });
    const entry = createClockEntry({ orderFile });
    const request = createRequest({ finding: clockFinding });
    const { apply, store } = createStore();
    const { source, mapEditToWritten } = createSource({ documents: [] });

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        source,
        store,
      },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
        ...request,
        report: {
          ...request.report,
          findings: [uncataloguedFinding, clockFinding],
          debtFindingCounts: createFindingCounts({ findings: [uncataloguedFinding, clockFinding] }),
        },
      },
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        outcomes: [
          {
            ruleSet: TOOL_RULE_SET,
            address: "date-used-directly#clock-sources",
            file: ORDER_FILE,
            effect: "recorded",
            findings: 1,
          },
          {
            address: "unknown-symptom#nowhere",
            file: ORDER_FILE,
            effect: "unrecordable",
            because: { kind: "no-check" },
          },
        ],
        recounted: [],
        increased: [],
      },
    });
    expect(mapEditToWritten).toHaveBeenCalledWith({
      edit: {
        write: [
          { file: DEBT_FILE, entries: [{ kind: "added", record: { kind: "debt", ...entry } }] },
        ],
        remove: [],
        removed: [],
      },
    });
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it("writes nothing when every finding is one it cannot record debt for", () => {
    const { reportCatalogue } = createReportFixtures();
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const clockFinding = createClockFinding({ orderFile: orderFile.value });
    const uncataloguedFinding = createUncataloguedFinding({ clockFinding });
    const request = createRequest({ finding: clockFinding });
    const { apply, store } = createStore();
    const { source, mapEditToWritten } = createSource({ documents: [] });

    const recorded = recordDebt({
      ports: {
        recordsFolder: recordsFolder.value,
        source,
        store,
      },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
        ...request,
        report: {
          ...request.report,
          findings: [uncataloguedFinding],
          debtFindingCounts: createFindingCounts({ findings: [uncataloguedFinding] }),
        },
      },
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        outcomes: [
          {
            address: "unknown-symptom#nowhere",
            file: ORDER_FILE,
            effect: "unrecordable",
            because: { kind: "no-check" },
          },
        ],
        recounted: [],
        increased: [],
      },
    });
    expect(mapEditToWritten).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it("writes nothing, reads nothing and prints nothing when the run left nothing unanswered", () => {
    const { reportCatalogue } = createReportFixtures();
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const clockFinding = createClockFinding({ orderFile: orderFile.value });
    const request = createRequest({ finding: clockFinding });
    const { apply, store } = createStore();
    const { source } = createSource({ documents: [] });

    const recorded = recordDebt({
      ports: {
        recordsFolder: recordsFolder.value,
        source,
        store,
      },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
        ...request,
        report: { ...request.report, findings: [] },
      },
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: NO_EFFECTS,
    });
    expect(source.read).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it("lowers an over-counted record without a base when nothing else is to be recorded, since lowering needs no touched set", () => {
    const { reportCatalogue } = createReportFixtures();
    const repoPaths = RECORD_FILES;
    assert(areRepoPaths(repoPaths));
    const { orderFile, debtFile, recordsFolder } = repoPaths;
    const clockFinding = createClockFinding({ orderFile });
    const request = createRequest({ finding: clockFinding });
    const { apply, store } = createStore();
    const { source, mapEditToWritten } = createSource({
      documents: [createDebtDocument({ debtFile })],
    });
    const written = { write: [{ file: debtFile, document: "as written" }], remove: [] };
    mapEditToWritten.mockReturnValue({ outcome: "ok", value: written });
    const heldClockDebt = createHeldClockDebt({
      debtFile,
      orderFile,
    });
    const counted = {
      place: heldClockDebt.place,
      debt: { ...heldClockDebt.record, findings: 2 },
    };

    const recorded = recordDebt({
      ports: { recordsFolder, source, store },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
        ...request,
        report: {
          ...request.report,
          findings: [],
          debtCounts: [{ ...counted, ...CLOCK_ANSWERED_ONCE }],
        },
        touched: UNMEASURED,
      },
    });

    expect({ recorded, edits: mapEditToWritten.mock.calls, stored: apply.mock.calls }).toEqual({
      recorded: {
        outcome: "ok",
        value: { ...NO_EFFECTS, recounted: [{ ...counted, findings: 1 }] },
      },
      edits: [
        [
          {
            edit: {
              write: [
                { file: debtFile, entries: [{ kind: "read", place: counted.place, findings: 1 }] },
              ],
              remove: [],
              removed: [],
            },
          },
        ],
      ],
      stored: [[{ edit: written }]],
    });
  });

  it("replaces whole-symptom debt on an untouched file with counted debt per check under no-new-findings, adding them and removing it in one edit", () => {
    const { reportCatalogue } = createReportFixtures();
    const repoPaths = RECORD_FILES;
    assert(areRepoPaths(repoPaths));
    const { orderFile, debtFile, recordsFolder } = repoPaths;
    const clockFinding = createClockFinding({ orderFile });
    const wholeClockCount = createWholeClockCount({
      debtFile,
      orderFile,
    });
    const wholeClockReplaced = createWholeClockReplaced({ wholeClockCount });
    const clockSourcesAddition = createClockSourcesAddition({
      debtFile,
      orderFile,
    });
    const request = createRequest({ finding: clockFinding });
    const { apply, store } = createStore();
    const landing = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landing.outcome === "ok");
    const { source, mapEditToWritten } = createSource({
      documents: [createDebtDocument({ debtFile })],
    });
    const written = { write: [{ file: debtFile, document: "as written" }], remove: [] };
    mapEditToWritten.mockReturnValue({ outcome: "ok", value: written });

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        source,
        store,
      },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
        ...request,
        report: { ...request.report, findings: [], debtCounts: [wholeClockCount] },
        touched: { measured: "pinned-ancestor", paths: new Set(), landingRevision: landing.value },
      },
    });

    expect({ recorded, edits: mapEditToWritten.mock.calls, stored: apply.mock.calls }).toEqual({
      recorded: {
        outcome: "ok",
        value: { ...NO_EFFECTS, recounted: [wholeClockReplaced] },
      },
      edits: [
        [
          {
            edit: {
              write: [
                {
                  file: debtFile,
                  entries: [{ kind: "added", record: clockSourcesAddition.record }],
                },
              ],
              remove: [],
              removed: [{ file: debtFile, index: 0 }],
            },
          },
        ],
      ],
      stored: [[{ edit: written }]],
    });
  });

  it("fails with git's own words when the run could not measure the change", () => {
    const { reportCatalogue } = createReportFixtures();
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const clockFinding = createClockFinding({ orderFile: orderFile.value });
    const request = createRequest({ finding: clockFinding });
    const { apply, store } = createStore();

    const recorded = recordDebt({
      ports: {
        recordsFolder: recordsFolder.value,
        source: createSource({ documents: [] }).source,
        store,
      },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
        ...request,
        touched: UNMEASURED,
      },
    });

    expect(recorded).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        detail: {
          kind: "git-failed",
          command: "git diff",
          fault: { kind: "parser-text", parser: "git", text: "bad revision" },
        },
      },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("fails naming the revision that shares no history with HEAD", () => {
    const { reportCatalogue } = createReportFixtures();
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const clockFinding = createClockFinding({ orderFile: orderFile.value });
    const request = createRequest({ finding: clockFinding });
    const { apply, store } = createStore();

    const recorded = recordDebt({
      ports: {
        recordsFolder: recordsFolder.value,
        source: createSource({ documents: [] }).source,
        store,
      },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
        ...request,
        touched: { measured: "no", base: { state: "without-merge-base", revision: "origin/main" } },
      },
    });

    expect({ recorded, stored: apply.mock.calls }).toEqual({
      recorded: {
        outcome: "failed",
        error: { kind: "revision-without-merge-base", revision: "origin/main" },
      },
      stored: [],
    });
  });

  it("passes on the failure of the store that could not write", () => {
    const { reportCatalogue } = createReportFixtures();
    const repoPaths = RECORD_FILES;
    assert(areRepoPaths(repoPaths));
    const { orderFile, recordsFolder } = repoPaths;
    const clockFinding = createClockFinding({ orderFile });
    const request = createRequest({ finding: clockFinding });
    const { apply, store } = createStore();
    apply.mockReturnValue({
      outcome: "failed",
      error: {
        kind: "file-unwritable",
        path: "/work/shop/hone-records/debt/date-used-directly.json",
        detail: "EACCES",
      },
    });

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        source: createSource({ documents: [] }).source,
        store,
      },
      run: { ...request, engines: createCheckEngines({ catalogues: [reportCatalogue] }) },
    });

    expect(recorded).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unwritable",
        path: "/work/shop/hone-records/debt/date-used-directly.json",
        detail: "EACCES",
      },
    });
  });

  it("passes on the refusal of the records folder that cannot write the edit, storing nothing", () => {
    const { reportCatalogue } = createReportFixtures();
    const repoPaths = RECORD_FILES;
    assert(areRepoPaths(repoPaths));
    const { orderFile, debtFile, recordsFolder } = repoPaths;
    const clockFinding = createClockFinding({ orderFile });
    const request = createRequest({ finding: clockFinding });
    const { apply, store } = createStore();
    const { source, mapEditToWritten } = createSource({ documents: [] });
    mapEditToWritten.mockReturnValue({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [{ kind: "not-a-records-file", file: debtFile }],
      },
    });

    const recorded = recordDebt({
      ports: { recordsFolder, source, store },
      run: { ...request, engines: createCheckEngines({ catalogues: [reportCatalogue] }) },
    });

    expect({ recorded, stored: apply.mock.calls }).toEqual({
      recorded: {
        outcome: "failed",
        error: {
          kind: "records-documents",
          refusals: [{ kind: "not-a-records-file", file: DEBT_FILE }],
        },
      },
      stored: [],
    });
  });
});

const createPaidDebt = (request: {
  readonly debtFile: RepoPath;
  readonly orderFile: RepoPath;
}): { readonly place: RecordPlace; readonly record: StatedDebt } => ({
  place: { file: request.debtFile, index: 0 },
  record: {
    kind: "debt",
    symptom: DATE_USED_DIRECTLY,
    reach: WHOLE_SYMPTOM,
    file: request.orderFile,
    holding: { held: "stated" },
  },
});

describe("hone prune-debt over a run's paid, stale and forfeited debt", () => {
  it("removes exactly the debt the report listed, from the document that holds it", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const paidDebt = createPaidDebt({ debtFile: debtFile.value, orderFile: orderFile.value });
    const { apply, store } = createStore();
    const { source, mapEditToWritten } = createSource({
      documents: [createPairedDebtDocument({ debtFile: debtFile.value })],
    });
    const written = { write: [{ file: debtFile.value, document: "as written" }], remove: [] };
    mapEditToWritten.mockReturnValue({ outcome: "ok", value: written });

    const pruned = pruneDebt({
      ports: { source, store },
      report: {
        paid: [{ debt: paidDebt, answeredBy: [] }],
        stale: [],
        forfeited: [],
        debtCounts: [],
      },
      touched: NOTHING_CHANGED,
    });

    expect(pruned).toEqual({
      outcome: "ok",
      value: {
        debts: {
          removed: [{ place: paidDebt.place, debt: paidDebt.record, reason: "paid" }],
          recounted: [],
        },
        records: [],
      },
    });
    expect(mapEditToWritten).toHaveBeenCalledWith({
      edit: {
        write: [
          { file: DEBT_FILE, entries: [{ kind: "read", place: { file: DEBT_FILE, index: 1 } }] },
        ],
        remove: [],
        removed: [{ file: DEBT_FILE, index: 0 }],
      },
    });
    expect(apply).toHaveBeenCalledWith({ edit: written });
  });

  it("removes the stale debt and the forfeited debt the report listed, each with its reason", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const staleDebt = createPaidDebt({ debtFile: debtFile.value, orderFile: orderFile.value });
    const forfeitedDebt = { ...staleDebt, place: { file: debtFile.value, index: 1 } };
    const { store } = createStore();
    const { source } = createSource({
      documents: [createPairedDebtDocument({ debtFile: debtFile.value })],
    });

    const pruned = pruneDebt({
      ports: { source, store },
      report: {
        paid: [],
        stale: [{ kind: "record", record: { placed: staleDebt, reason: "credited-nothing" } }],
        forfeited: [forfeitedDebt],
        debtCounts: [],
      },
      touched: NOTHING_CHANGED,
    });

    expect(pruned).toEqual({
      outcome: "ok",
      value: {
        debts: {
          removed: [
            { place: staleDebt.place, debt: staleDebt.record, reason: "credited-nothing" },
            { place: forfeitedDebt.place, debt: forfeitedDebt.record, reason: "forfeited" },
          ],
          recounted: [],
        },
        records: [],
      },
    });
  });

  it("removes a stale authorised location in the same edit as the debt, giving it back beside the debt", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const newFile = createRepoPath(NEW_FILE);
    assert(newFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const locationFile = createRepoPath(LOCATION_FILE);
    assert(locationFile.outcome === "ok");
    const paidDebt = createPaidDebt({ debtFile: debtFile.value, orderFile: orderFile.value });
    const staleLocation = createAuthorisedLocation({
      place: { file: locationFile.value, index: 0 },
      touchedFile: newFile.value,
      whyChain: CAUSAL_WHY_CHAIN,
    });
    const { apply, store } = createStore();
    const { source, mapEditToWritten } = createSource({
      documents: [
        createDebtDocument({ debtFile: debtFile.value }),
        {
          file: locationFile.value,
          entries: [{ kind: "read", place: { file: locationFile.value, index: 0 } }],
        },
      ],
    });
    const written = { write: [], remove: [debtFile.value, locationFile.value] };
    mapEditToWritten.mockReturnValue({ outcome: "ok", value: written });

    const pruned = pruneDebt({
      ports: { source, store },
      report: {
        paid: [{ debt: paidDebt, answeredBy: [] }],
        stale: [{ kind: "record", record: { placed: staleLocation, reason: "file-gone" } }],
        forfeited: [],
        debtCounts: [],
      },
      touched: NOTHING_CHANGED,
    });

    expect({ pruned, edits: mapEditToWritten.mock.calls, applied: apply.mock.calls }).toEqual({
      pruned: {
        outcome: "ok",
        value: {
          debts: {
            removed: [{ place: paidDebt.place, debt: paidDebt.record, reason: "paid" }],
            recounted: [],
          },
          records: [{ placed: staleLocation, reason: "file-gone" }],
        },
      },
      edits: [
        [
          {
            edit: {
              write: [],
              remove: [DEBT_FILE, LOCATION_FILE],
              removed: [
                { file: DEBT_FILE, index: 0 },
                { file: LOCATION_FILE, index: 0 },
              ],
            },
          },
        ],
      ],
      applied: [[{ edit: written }]],
    });
  });

  it("writes nothing when the report lists nothing to remove", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const { apply, store } = createStore();
    const { source, mapEditToWritten } = createSource({
      documents: [createDebtDocument({ debtFile: debtFile.value })],
    });

    const pruned = pruneDebt({
      ports: { source, store },
      report: { paid: [], stale: [], forfeited: [], debtCounts: [] },
      touched: NOTHING_CHANGED,
    });

    expect(pruned).toEqual({
      outcome: "ok",
      value: { debts: { removed: [], recounted: [] }, records: [] },
    });
    expect(mapEditToWritten).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it("lowers the count of debt above what the run answers, writing the recounted document", () => {
    const repoPaths = RECOUNT_FILES;
    assert(areRepoPaths(repoPaths));
    const { orderFile, newFile, touchedFile, debtFile } = repoPaths;
    const newAndWebhookChanged = createNewAndWebhookChanged({ touchedFile, newFile });
    const { apply, store } = createStore();
    const counted: { readonly place: RecordPlace; readonly debt: StatedDebt } = {
      place: { file: debtFile, index: 0 },
      debt: {
        kind: "debt",
        symptom: DATE_USED_DIRECTLY,
        reach: WHOLE_SYMPTOM,
        file: orderFile,
        holding: { held: "stated" },
        findings: 3,
      },
    };
    const { source, mapEditToWritten } = createSource({
      documents: [createDebtDocument({ debtFile })],
    });
    const written = { write: [{ file: debtFile, document: "as written" }], remove: [] };
    mapEditToWritten.mockReturnValue({ outcome: "ok", value: written });

    const pruned = pruneDebt({
      ports: { source, store },
      report: {
        paid: [],
        forfeited: [],
        stale: [
          {
            kind: "record",
            record: { ...MISCOUNTED, ...counted, recorded: 3, answered: 1 },
          },
        ],
        debtCounts: [{ ...counted, ...CLOCK_ANSWERED_ONCE }],
      },
      touched: newAndWebhookChanged,
    });

    expect(pruned).toEqual({
      outcome: "ok",
      value: {
        debts: {
          removed: [],
          recounted: [{ place: counted.place, debt: counted.debt, findings: 1 }],
        },
        records: [],
      },
    });
    expect(mapEditToWritten).toHaveBeenCalledWith({
      edit: {
        write: [{ file: debtFile, entries: [{ kind: "read", place: counted.place, findings: 1 }] }],
        remove: [],
        removed: [],
      },
    });
    expect(apply).toHaveBeenCalledWith({ edit: written });
  });

  it("raises a count of 0 to what the run answers, on an untouched and a touched file", () => {
    const repoPaths = RECOUNT_FILES;
    assert(areRepoPaths(repoPaths));
    const { orderFile, newFile, touchedFile, debtFile } = repoPaths;
    const newAndWebhookChanged = createNewAndWebhookChanged({ touchedFile, newFile });
    const { apply, store } = createStore();
    const heldClockDebt = createHeldClockDebt({ debtFile, orderFile });
    const debt: StatedDebt = { ...heldClockDebt.record, findings: 0 };
    const untouched = { place: heldClockDebt.place, debt };
    const touched = {
      place: { file: debtFile, index: 1 },
      debt: { ...debt, file: touchedFile },
    };
    const checks = [{ check: "date-used-directly#clock-sources", answered: 1 }] as const;
    const { source, mapEditToWritten } = createSource({
      documents: [createPairedDebtDocument({ debtFile })],
    });
    const written = { write: [{ file: debtFile, document: "as written" }], remove: [] };
    mapEditToWritten.mockReturnValue({ outcome: "ok", value: written });

    const pruned = pruneDebt({
      ports: { source, store },
      report: {
        paid: [],
        forfeited: [],
        stale: [],
        debtCounts: [
          { ...untouched, answered: 1, checks },
          { ...touched, answered: 1, checks },
        ],
      },
      touched: newAndWebhookChanged,
    });

    expect({ pruned, edits: mapEditToWritten.mock.calls, stored: apply.mock.calls }).toEqual({
      pruned: {
        outcome: "ok",
        value: {
          debts: {
            removed: [],
            recounted: [
              { ...untouched, findings: 1 },
              { ...touched, findings: 1 },
            ],
          },
          records: [],
        },
      },
      edits: [
        [
          {
            edit: {
              write: [
                {
                  file: debtFile,
                  entries: [
                    { kind: "read", place: untouched.place, findings: 1 },
                    { kind: "read", place: touched.place, findings: 1 },
                  ],
                },
              ],
              remove: [],
              removed: [],
            },
          },
        ],
      ],
      stored: [[{ edit: written }]],
    });
  });

  it("replaces whole-symptom debt on an untouched file under no-new-findings, adding the counted debt and removing the record", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const wholeClockCount = createWholeClockCount({
      debtFile: debtFile.value,
      orderFile: orderFile.value,
    });
    const wholeClockReplaced = createWholeClockReplaced({ wholeClockCount });
    const clockSourcesAddition = createClockSourcesAddition({
      debtFile: debtFile.value,
      orderFile: orderFile.value,
    });
    const { apply, store } = createStore();
    const landing = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landing.outcome === "ok");
    const { source, mapEditToWritten } = createSource({
      documents: [createDebtDocument({ debtFile: debtFile.value })],
    });
    const written = { write: [{ file: debtFile.value, document: "as written" }], remove: [] };
    mapEditToWritten.mockReturnValue({ outcome: "ok", value: written });

    const pruned = pruneDebt({
      ports: { source, store },
      report: { paid: [], forfeited: [], stale: [], debtCounts: [wholeClockCount] },
      touched: { measured: "pinned-ancestor", paths: new Set(), landingRevision: landing.value },
    });

    expect({ pruned, edits: mapEditToWritten.mock.calls, stored: apply.mock.calls }).toEqual({
      pruned: {
        outcome: "ok",
        value: {
          debts: { removed: [], recounted: [wholeClockReplaced] },
          records: [],
        },
      },
      edits: [
        [
          {
            edit: {
              write: [
                {
                  file: debtFile.value,
                  entries: [{ kind: "added", record: clockSourcesAddition.record }],
                },
              ],
              remove: [],
              removed: [{ file: debtFile.value, index: 0 }],
            },
          },
        ],
      ],
      stored: [[{ edit: written }]],
    });
  });

  it("leaves an undercounted whole-symptom debt as written while a check it reaches could not judge its untouched file, under no-new-findings", () => {
    const paths = RECORD_FILES;
    assert(areRepoPaths(paths));
    const { orderFile, debtFile } = paths;
    const { place, debt } = createWholeClockCount({ debtFile, orderFile });
    const { apply, store } = createStore();
    const landing = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landing.outcome === "ok");
    const { source } = createSource({ documents: [createDebtDocument({ debtFile })] });

    const pruned = pruneDebt({
      ports: { source, store },
      report: {
        paid: [],
        forfeited: [],
        stale: [
          {
            kind: "record",
            record: {
              reason: "miscounted",
              measured: "some-checks",
              place,
              debt: { ...debt, findings: 1 },
              recorded: 1,
              answered: 2,
            },
          },
        ],
        debtCounts: [],
      },
      touched: { measured: "pinned-ancestor", paths: new Set(), landingRevision: landing.value },
    });

    expect({ pruned, stored: apply.mock.calls }).toEqual({
      pruned: { outcome: "ok", value: { debts: { removed: [], recounted: [] }, records: [] } },
      stored: [],
    });
  });

  it("recounts before removing, so the removal keeps the recount, and applies the edit once", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const paidDebt = createPaidDebt({ debtFile: debtFile.value, orderFile: orderFile.value });
    const { apply, store } = createStore();
    const counted = {
      place: { file: debtFile.value, index: 1 },
      debt: { ...paidDebt.record, findings: 3 },
    };
    const { source, mapEditToWritten } = createSource({
      documents: [createPairedDebtDocument({ debtFile: debtFile.value })],
    });
    const written = { write: [{ file: debtFile.value, document: "as written" }], remove: [] };
    mapEditToWritten.mockReturnValue({ outcome: "ok", value: written });

    const pruned = pruneDebt({
      ports: { source, store },
      report: {
        paid: [{ debt: paidDebt, answeredBy: [] }],
        forfeited: [],
        stale: [
          {
            kind: "record",
            record: { ...MISCOUNTED, ...counted, recorded: 3, answered: 1 },
          },
        ],
        debtCounts: [{ ...counted, ...CLOCK_ANSWERED_ONCE }],
      },
      touched: NOTHING_CHANGED,
    });

    expect({ pruned, edits: mapEditToWritten.mock.calls, applied: apply.mock.calls }).toEqual({
      pruned: {
        outcome: "ok",
        value: {
          debts: {
            removed: [{ place: paidDebt.place, debt: paidDebt.record, reason: "paid" }],
            recounted: [{ place: counted.place, debt: counted.debt, findings: 1 }],
          },
          records: [],
        },
      },
      edits: [
        [
          {
            edit: {
              write: [
                {
                  file: debtFile.value,
                  entries: [{ kind: "read", place: counted.place, findings: 1 }],
                },
              ],
              remove: [],
              removed: [{ file: debtFile.value, index: 0 }],
            },
          },
        ],
      ],
      applied: [[{ edit: written }]],
    });
  });
});

const createAuthorisedLocation = (request: {
  readonly place: RecordPlace;
  readonly touchedFile: RepoPath;
  readonly whyChain: WhyChain;
}): PlacedRecord => ({
  place: request.place,
  record: {
    kind: "authorised-location",
    symptom: CLAIMED_TYPE,
    reach: { reaches: "one-check", check: CAST_CHECK },
    file: request.touchedFile,
    holding: {
      binding: {},
      held: "stated",
      owing: {
        matches: "the-catalogue",
        case: { ruleSet: "hone", name: "gives-a-value-its-type" },
        owes: { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" },
      },
      whyChain: request.whyChain,
    },
  },
});

const createAuthoriseRequest = (request: { readonly touchedFile: RepoPath }): AuthoriseRequest => ({
  answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  file: request.touchedFile,
  case: "gives-a-value-its-type",
  owes: "declared-not-asserted",
  whys: CAUSAL_WHY_CHAIN.whys,
  rootCause: CAUSAL_WHY_CHAIN.rootCause,
  rootEvidence: CAUSAL_WHY_CHAIN.rootEvidence,
  readback: CAUSAL_WHY_CHAIN.readback,
  owner: CAUSAL_WHY_CHAIN.owner,
});

const createAddedDocument = (request: {
  readonly authorisedFile: RepoPath;
  readonly touchedFile: RepoPath;
}): RecordsDocument => ({
  file: request.authorisedFile,
  entries: [
    {
      kind: "added",
      record: {
        kind: "authorised-location",
        answers: "claimed-type",
        file: request.touchedFile,
        case: "gives-a-value-its-type",
        owes: "declared-not-asserted",
        whyChain: CAUSAL_WHY_CHAIN,
      },
    },
  ],
});

describe("hone authorise over the person's arguments", () => {
  it("writes the one record when the reading accepts it", () => {
    const { reportCatalogue } = createReportFixtures();
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authoriseRequest = createAuthoriseRequest({ touchedFile: touchedFile.value });
    const addedDocument = createAddedDocument({
      authorisedFile: authorisedFile.value,
      touchedFile: touchedFile.value,
    });
    const { apply, store } = createStore();
    const { source, mapEditToWritten } = createSource({ documents: [] });
    const written = {
      write: [{ file: authorisedFile.value, document: "as written" }],
      remove: [],
    };
    mapEditToWritten.mockReturnValue({ outcome: "ok", value: written });

    const authorised = authorise({
      ports: {
        recordsFolder: recordsFolder.value,
        content: createRuleContent({
          catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
        }),
        source,
        store,
      },
      intent: "add",
      request: authoriseRequest,
    });

    expect(authorised).toEqual({
      outcome: "ok",
      value: {
        intent: "add",
        authorising: {
          judged: "accepted",
          edit: { write: [addedDocument], remove: [], removed: [] },
        },
      },
    });
    expect(mapEditToWritten).toHaveBeenCalledWith({
      edit: { write: [addedDocument], remove: [], removed: [] },
    });
    expect(apply).toHaveBeenCalledWith({ edit: written });
  });

  it("writes nothing when the reading refuses the chain", () => {
    const { reportCatalogue } = createReportFixtures();
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authoriseRequest = createAuthoriseRequest({ touchedFile: touchedFile.value });
    const { apply, store } = createStore();
    const { source, mapDocumentsToReading } = createSource({ documents: [] });
    mapDocumentsToReading.mockReturnValue(
      createReading({
        records: [],
        refused: [
          {
            place: { file: authorisedFile.value, index: 0 },
            refusals: [{ kind: "form-refused", faults: [{ kind: "root-cause-missing" }] }],
          },
        ],
      }),
    );

    const authorised = authorise({
      ports: {
        recordsFolder: recordsFolder.value,
        content: createRuleContent({
          catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
        }),
        source,
        store,
      },
      intent: "add",
      request: { ...authoriseRequest, rootCause: "no" },
    });

    expect(authorised).toEqual({
      outcome: "ok",
      value: {
        intent: "add",
        authorising: {
          judged: "refused",
          refusals: [
            {
              kind: "form-refused",
              faults: [{ kind: "root-cause-missing" }],
            },
          ],
        },
      },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("writes nothing for a record already held", () => {
    const { reportCatalogue } = createReportFixtures();
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const authorisedFile = createRepoPath(AUTHORISED_FILE);
    assert(authorisedFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authoriseRequest = createAuthoriseRequest({ touchedFile: touchedFile.value });
    const { apply, store } = createStore();
    const { source, mapDocumentsToReading } = createSource({
      documents: [
        {
          file: authorisedFile.value,
          entries: [{ kind: "read", place: { file: authorisedFile.value, index: 0 } }],
        },
      ],
    });
    mapDocumentsToReading.mockReturnValue(
      createReading({
        records: [],
        refused: [
          {
            place: { file: authorisedFile.value, index: 1 },
            refusals: [{ kind: "duplicate", of: { file: authorisedFile.value, index: 0 } }],
          },
        ],
      }),
    );

    const authorised = authorise({
      ports: {
        recordsFolder: recordsFolder.value,
        content: createRuleContent({
          catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
        }),
        source,
        store,
      },
      intent: "add",
      request: authoriseRequest,
    });

    expect(authorised).toEqual({
      outcome: "ok",
      value: { intent: "add", authorising: { judged: "already-held", heldIn: AUTHORISED_FILE } },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  const REPOINT_FILES = {
    touchedFile: TOUCHED_FILE,
    authorisedFile: AUTHORISED_FILE,
    recordsFolder: RECORDS_FOLDER,
  };

  const createHeldLocationRepoint = (input: {
    readonly touchedFile: RepoPath;
    readonly authorisedFile: RepoPath;
    readonly recordsFolder: RepoPath;
  }) => {
    const { reportCatalogue } = createReportFixtures();
    const { touchedFile, authorisedFile, recordsFolder } = input;
    const heldPlace = { file: authorisedFile, index: 1 };
    const heldLocation = createAuthorisedLocation({
      place: heldPlace,
      touchedFile,
      whyChain: { ...CAUSAL_WHY_CHAIN, rootEvidence: "an earlier grep" },
    });
    const givenLocation = createAuthorisedLocation({
      place: { file: authorisedFile, index: 0 },
      touchedFile,
      whyChain: CAUSAL_WHY_CHAIN,
    });
    const { apply, store } = createStore();
    const { source, mapEditToWritten, mapDocumentsToReading } = createSource({
      documents: [createPairedDebtDocument({ debtFile: authorisedFile })],
    });
    const refused: readonly RefusedRecord[] = [
      {
        place: { file: authorisedFile, index: 2 },
        refusals: [{ kind: "duplicate", of: heldPlace }],
      },
    ];
    mapDocumentsToReading
      .mockReturnValueOnce(createReading({ records: [heldLocation], refused }))
      .mockReturnValueOnce(createReading({ records: [givenLocation], refused: [] }));
    const repointed: RecordsDocument = {
      file: authorisedFile,
      entries: [
        { kind: "read", place: { file: authorisedFile, index: 0 } },
        { kind: "read", place: heldPlace, evidence: CAUSAL_WHY_CHAIN },
      ],
    };
    const command: Parameters<typeof authorise>[0] = {
      ports: {
        recordsFolder,
        content: createRuleContent({
          catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
        }),
        source,
        store,
      },
      intent: "repoint",
      request: createAuthoriseRequest({ touchedFile }),
    };
    return { command, mapEditToWritten, apply, heldPlace, repointed };
  };

  it("with the intent to repoint, reports the held location repointed with only its evidence replaced", () => {
    assert(areRepoPaths(REPOINT_FILES));
    const { command, heldPlace, repointed } = createHeldLocationRepoint(REPOINT_FILES);

    const authorised = authorise(command);

    expect(authorised).toEqual({
      outcome: "ok",
      value: {
        intent: "repoint",
        repointing: {
          judged: "repointed",
          edit: { write: [repointed], remove: [], removed: [] },
          place: heldPlace,
        },
      },
    });
  });

  it("with the intent to repoint, writes and stores that evidence replacement", () => {
    assert(areRepoPaths(REPOINT_FILES));
    const { authorisedFile } = REPOINT_FILES;
    const { command, mapEditToWritten, apply, repointed } =
      createHeldLocationRepoint(REPOINT_FILES);
    const written = { write: [{ file: authorisedFile, document: "as written" }], remove: [] };
    mapEditToWritten.mockReturnValue({ outcome: "ok", value: written });

    authorise(command);

    expect({ edits: mapEditToWritten.mock.calls, stored: apply.mock.calls }).toEqual({
      edits: [[{ edit: { write: [repointed], remove: [], removed: [] } }]],
      stored: [[{ edit: written }]],
    });
  });

  it("with the intent to repoint, writes nothing when no location with that identity is held", () => {
    const { reportCatalogue } = createReportFixtures();
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authoriseRequest = createAuthoriseRequest({ touchedFile: touchedFile.value });
    const { apply, store } = createStore();

    const authorised = authorise({
      ports: {
        recordsFolder: recordsFolder.value,
        content: createRuleContent({
          catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
        }),
        source: createSource({ documents: [] }).source,
        store,
      },
      intent: "repoint",
      request: authoriseRequest,
    });

    expect(authorised).toEqual({
      outcome: "ok",
      value: { intent: "repoint", repointing: { judged: "not-held" } },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("fails when the records folder cannot be read, writing nothing", () => {
    const { reportCatalogue } = createReportFixtures();
    const touchedFile = createRepoPath(TOUCHED_FILE);
    assert(touchedFile.outcome === "ok");
    const recordsFolder = createRepoPath(RECORDS_FOLDER);
    assert(recordsFolder.outcome === "ok");
    const authoriseRequest = createAuthoriseRequest({ touchedFile: touchedFile.value });
    const { apply, store } = createStore();

    const authorised = authorise({
      ports: {
        recordsFolder: recordsFolder.value,
        content: createRuleContent({
          catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
        }),
        source: {
          read: vi.fn<RecordsSource["read"]>().mockReturnValue({
            outcome: "failed",
            error: {
              kind: "records-folder-unreadable",
              folder: recordsFolder.value,
              detail: "EACCES",
            },
          }),
        },
        store,
      },
      intent: "add",
      request: authoriseRequest,
    });

    expect(authorised).toEqual({
      outcome: "failed",
      error: {
        kind: "records-folder",
        failure: { kind: "records-folder-unreadable", folder: RECORDS_FOLDER, detail: "EACCES" },
      },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it.each(["add", "repoint"] as const)(
    "with the intent to %s, judges the location in the records folder the ports carry",
    (intent) => {
      const { reportCatalogue } = createReportFixtures();
      const touchedFile = createRepoPath(TOUCHED_FILE);
      assert(touchedFile.outcome === "ok");
      const authoriseRequest = createAuthoriseRequest({ touchedFile: touchedFile.value });
      const recordsFolder = createRepoPath("config/records");
      assert(recordsFolder.outcome === "ok");
      const addedFile = createRepoPath("config/records/authorised-locations/claimed-type.json");
      assert(addedFile.outcome === "ok");
      const addedDocument = createAddedDocument({
        authorisedFile: addedFile.value,
        touchedFile: touchedFile.value,
      });
      const content = createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
      });
      const { store } = createStore();
      const { source, mapDocumentsToReading } = createSource({ documents: [] });

      authorise({
        ports: { recordsFolder: recordsFolder.value, content, source, store },
        intent,
        request: authoriseRequest,
      });

      expect(mapDocumentsToReading.mock.calls).toEqual([
        [
          {
            documents: [addedDocument],
            content,
            base: { measured: "no", base: { state: "not-given" } },
          },
        ],
      ]);
    },
  );
});
