import { assert, describe, expect, it, vi } from "vitest";

import type {
  AttributedCheckException,
  CheckFinding,
  NamedGovernedRun,
} from "../../domain/finding/governance.ts";
import { createCheckEngines } from "../../domain/language-layer/rule-content.ts";
import type {
  Case,
  Check,
  Engine,
  Principle,
  RecordKind,
  Recipe,
  Rule,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type { DebtCount, OverCountedDebt } from "../../domain/records/answering/debt-counts.ts";
import { createFindingCounts } from "../../domain/records/answering/finding-counts.ts";
import type { RecordedDebtEffects } from "../../domain/records/debt/recorded-debt-effects.ts";
import type {
  PlacedRecord,
  RecordPlace,
  RecordsDocument,
  RecordsDocumentRefusal,
  RefusedRecord,
  StatedDebt,
  SymptomReach,
} from "../../domain/records/hone-records/hone-record.ts";
import type { RecordsEdit } from "../../domain/records/hone-records/records-edit.ts";
import type { WhyChain } from "../../domain/records/why-chain.ts";
import { createCommit } from "../../domain/repository/commit.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { TouchedSet } from "../../domain/repository/touched-set.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../domain/rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../../domain/rule-set/rule-set-name-of.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { AuthoriseRequest } from "../ports/authorising.ts";
import type { RecordsEditor } from "../ports/records/records-editor.ts";
import type { RecordsReader } from "../ports/records/records-reader.ts";
import type { RecordsSource } from "../ports/records/records-source.ts";
import type { RecordsStore } from "../ports/records/records-store.ts";
import { authoriseOf, pruneDebt, type RecordDebtRequest, recordDebt } from "./record-commands.ts";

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

const CLOCK_SOURCES = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-17"),
  clause: clauseIdOf("clock-sources"),
};

const CAST_EXPRESSIONS = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-2"),
  clause: clauseIdOf("cast-expressions"),
};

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

const CLOCK_CHECK: Check = {
  name: "clock-sources",
  symptom: DATE_USED_DIRECTLY,
  page: "date-used-directly/clock-sources.md",
  clause: CLOCK_SOURCES,
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
};

const CAST_CHECK: Check = {
  name: "cast-expressions",
  symptom: CLAIMED_TYPE,
  page: "claimed-type/cast-expressions.md",
  clause: CAST_EXPRESSIONS,
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
};

const REPORT_CATALOGUE: SymptomCatalogue = {
  principles: [TESTS_ARE_OURS, AT_A_BOUNDARY, ONE_PLACE_DECIDES],
  rules: [PORTS_DECLARED_INSIDE, WRITTEN_OUT_ANSWERS, DOER_OR_ORCHESTRATOR, DECLARED_NOT_ASSERTED],
  cases: [NEEDS_THE_CURRENT_TIME, DOES_ONE_JOB, GIVES_A_VALUE_ITS_TYPE],
  recipes: [WORLD_VALUES_THROUGH_A_PORT],
  recordKinds: [AUTHORISED_LOCATION, DEBT],
  symptoms: [DATE_USED_DIRECTLY, CLAIMED_TYPE],
  clauses: [
    { clause: CLOCK_SOURCES, sight: { kind: "one-symptom", symptom: DATE_USED_DIRECTLY } },
    { clause: CAST_EXPRESSIONS, sight: { kind: "one-symptom", symptom: CLAIMED_TYPE } },
  ],
  checks: [CLOCK_CHECK, CAST_CHECK],
  namedBans: [],
};

const ORDER_FILE = "src/orders/charge-order.ts";

const NEW_FILE = "src/orders/refund-order.ts";

const TOUCHED_FILE = "src/adapters/stripe-webhook.ts";

const DEBT_FILE = "hone-records/debt/date-used-directly.json";

const WEBHOOK_DEBT_FILE = "hone-records/debt/claimed-type.json";

const AUTHORISED_FILE = "hone-records/authorised-locations/claimed-type.json";

const RECORDS_FOLDER = "hone-records";

const LOCATION_FILE = "hone-records/authorised-locations/date-used-directly.json";

const CLOCK_FINDING_BASE = {
  ruleSet: TOOL_RULE_SET,
  check: "date-used-directly#clock-sources",
  mechanism: AUDIT,
  anchor: { line: 14, column: 0 },
  snippet: "chargedAt",
} satisfies Omit<CheckFinding, "file">;

const createClockFinding = (file: RepoPath): CheckFinding => ({ ...CLOCK_FINDING_BASE, file });

const createUncataloguedFinding = (file: RepoPath): CheckFinding => ({
  ...CLOCK_FINDING_BASE,
  file,
  check: "unknown-symptom#nowhere",
});

const createTouchedFinding = (file: RepoPath): CheckFinding => ({
  ruleSet: TOOL_RULE_SET,
  check: "claimed-type#cast-expressions",
  mechanism: ESLINT,
  file,
  anchor: { line: 4, column: 9 },
  snippet: "body as Event",
});

const OK = { outcome: "ok", value: undefined } as const;

const CLOCK_DEBT_ENTRY = {
  answers: "date-used-directly#clock-sources",
  file: ORDER_FILE,
  findings: 1,
};

const WEBHOOK_DEBT_ENTRY = {
  answers: "claimed-type#cast-expressions",
  file: TOUCHED_FILE,
  findings: 1,
};

const createDebtDocument = (file: RepoPath): RecordsDocument => ({
  file,
  document: { version: 2, records: [CLOCK_DEBT_ENTRY] },
});

const createWebhookDebtDocument = (file: RepoPath): RecordsDocument => ({
  file,
  document: { version: 2, records: [WEBHOOK_DEBT_ENTRY] },
});

const createHeldClockDebt = (request: {
  readonly debtFile: RepoPath;
  readonly orderFile: RepoPath;
}): PlacedRecord => ({
  place: { file: request.debtFile, index: 0 },
  record: {
    kind: "debt",
    symptom: DATE_USED_DIRECTLY,
    reach: { reaches: "one-check", check: CLOCK_CHECK },
    file: request.orderFile,
    holding: { held: "stated" },
  },
});

const CLOCK_ANSWERED_ONCE: Pick<DebtCount, "answered" | "inlineExceptions" | "checks"> = {
  answered: 1,
  inlineExceptions: 0,
  checks: [{ check: "date-used-directly#clock-sources", answered: 1, inlineExceptions: 0 }],
};

const NO_EFFECTS: RecordedDebtEffects = {
  outcomes: [],
  recounted: [],
  unraised: [],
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
  inlineExceptions: 0,
  checks: [{ check: "date-used-directly#clock-sources", answered: 1, inlineExceptions: 0 }],
});

const createWholeClockReplaced = (count: DebtCount) => ({
  place: count.place,
  debt: count.debt,
  checks: [{ check: "date-used-directly#clock-sources", findings: 1 }],
});

const createClockSourcesAddition = (file: RepoPath) => ({
  file,
  entry: {
    answers: "date-used-directly#clock-sources",
    file: ORDER_FILE,
    findings: 1,
    note: "inherited",
  },
});

const createNotARecordsDocument = (file: RepoPath): readonly RecordsDocumentRefusal[] => [
  {
    kind: "document-refused",
    file,
    issues: [{ path: ["version"], message: "Invalid input: expected 2" }],
  },
];

const sourceOf = (request: {
  readonly documents: readonly RecordsDocument[];
}): Pick<RecordsSource, "read"> => ({
  read: vi.fn<RecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: request.documents }),
});

const storeOf = () => {
  const apply = vi.fn<RecordsStore["apply"]>().mockReturnValue(OK);
  return { apply, store: { apply } };
};

const readerRefusing = (request: {
  readonly refused: readonly RefusedRecord[];
}): Pick<RecordsReader, "recordsReadingOf"> => ({
  recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
    outcome: "ok",
    value: {
      records: [],
      refused: request.refused,
      notes: [],
      base: { measured: "no", base: { state: "not-given" } },
    },
  }),
});

const readerHolding = (request: {
  readonly records: readonly PlacedRecord[];
}): Pick<RecordsReader, "recordsReadingOf"> => ({
  recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
    outcome: "ok",
    value: {
      records: request.records,
      refused: [],
      notes: [],
      base: { measured: "no", base: { state: "not-given" } },
    },
  }),
});

const READER_HOLDING_NOTHING = readerHolding({ records: [] });

const createAddingEditor = (request: {
  readonly added: readonly RecordsDocument[];
}): Pick<
  RecordsEditor,
  | "documentsWithAdded"
  | "documentsWithRepointed"
  | "mapRecountsToDocuments"
  | "documentsWithRemoved"
  | "placeOfAddition"
  | "replaceRecord"
> => ({
  documentsWithAdded: vi
    .fn<RecordsEditor["documentsWithAdded"]>()
    .mockReturnValue({ outcome: "ok", value: request.added }),
  documentsWithRepointed: vi
    .fn<RecordsEditor["documentsWithRepointed"]>()
    .mockReturnValue({ outcome: "ok", value: [] }),
  mapRecountsToDocuments: vi
    .fn<RecordsEditor["mapRecountsToDocuments"]>()
    .mockReturnValue({ outcome: "ok", value: [] }),
  documentsWithRemoved: vi
    .fn<RecordsEditor["documentsWithRemoved"]>()
    .mockReturnValue({ outcome: "ok", value: { write: [], remove: [] } }),
  placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>(),
  replaceRecord: vi
    .fn<RecordsEditor["replaceRecord"]>()
    .mockReturnValue({ outcome: "ok", value: request.added }),
});

const createAuthorisingEditor = (request: {
  readonly added: readonly RecordsDocument[];
  readonly place: RecordPlace;
}) => ({
  ...createAddingEditor({ added: request.added }),
  placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>().mockReturnValue(request.place),
});

const createRemovingEditor = (request: {
  readonly edit: RecordsEdit;
  readonly recounted: readonly RecordsDocument[];
}): Pick<
  RecordsEditor,
  "documentsWithAdded" | "mapRecountsToDocuments" | "documentsWithRemoved"
> => ({
  documentsWithAdded: vi
    .fn<RecordsEditor["documentsWithAdded"]>()
    .mockReturnValue({ outcome: "ok", value: [] }),
  mapRecountsToDocuments: vi
    .fn<RecordsEditor["mapRecountsToDocuments"]>()
    .mockReturnValue({ outcome: "ok", value: request.recounted }),
  documentsWithRemoved: vi
    .fn<RecordsEditor["documentsWithRemoved"]>()
    .mockReturnValue({ outcome: "ok", value: request.edit }),
});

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
  base: { state: "git-failed", revision: "origin/main", gitMessage: "bad revision" },
};

const OVER_COUNTED = { reason: "over-counted", inlineExceptions: 0 } satisfies Pick<
  OverCountedDebt,
  "reason" | "inlineExceptions"
>;

describe("hone record-debt over a run's unanswered findings", () => {
  const walkerRun: NamedGovernedRun = {
    mechanism: AUDIT,
    nativeExceptions: [],
    coverableKinds: [],
    nestedConfigurations: [],
    unprojectedFolders: [],
  };
  const createRequest = (clockFinding: CheckFinding): RecordDebtRequest => ({
    report: {
      findings: [clockFinding],
      answered: [],
      unrecorded: [],
      stale: [],
      debtCounts: [],
      debtFindingCounts: createFindingCounts({ findings: [clockFinding] }),
    },
    runs: [walkerRun, { ...walkerRun, mechanism: ESLINT }],
    touched: NOTHING_CHANGED,
    changed: new Set(),
    totals: [],
    baselined: [],
    moved: [],
    leave: [],
  });

  it("reports a missing engine run without asking the records editor to write debt", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const clockFinding = createClockFinding(orderFile.value);
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();
    const recordsEditor = createAddingEditor({ added: [] });

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run: { ...request, runs: [] },
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        outcomes: [
          {
            address: "date-used-directly#clock-sources",
            file: orderFile.value,
            effect: "unrecordable",
            because: { kind: "no-run" },
          },
        ],
        recounted: [],
        unraised: [],
        increased: [],
      },
    });
    expect(recordsEditor.documentsWithAdded).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it("writes one debt record under hone-records/debt for the symptom and check, as the editor adds it", () => {
    const files = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [orderFile, debtFile] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const debtDocument = createDebtDocument(debtFile);
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();
    const recordsEditor = createAddingEditor({ added: [debtDocument] });

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run: request,
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        outcomes: [
          {
            ruleSet: TOOL_RULE_SET,
            address: "date-used-directly#clock-sources",
            file: orderFile,
            effect: "recorded",
            findings: 1,
          },
        ],
        recounted: [],
        unraised: [],
        increased: [],
      },
    });
    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith(
      expect.objectContaining({
        documents: [],
        additions: [{ file: debtFile, entry: CLOCK_DEBT_ENTRY }],
      }),
    );
    expect(apply).toHaveBeenCalledWith({ edit: { write: [debtDocument], remove: [] } });
  });

  it("repoints each record the run found held at a moved path, writing the repointed document, with no finding to record", () => {
    const files = everyOk({
      entries: [ORDER_FILE, DEBT_FILE, "src/charges/charge-order.ts"] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [orderFile, debtFile, moved] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const debtDocument = createDebtDocument(debtFile);
    const heldClockDebt = createHeldClockDebt({ debtFile, orderFile });
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();
    const repointedDocument: RecordsDocument = {
      file: debtFile,
      document: { version: 2, records: [{ ...CLOCK_DEBT_ENTRY, file: moved }] },
    };
    const recordsEditor = {
      ...createAddingEditor({ added: [] }),
      documentsWithRepointed: vi
        .fn<RecordsEditor["documentsWithRepointed"]>()
        .mockReturnValue({ outcome: "ok", value: [repointedDocument] }),
    };

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: readerHolding({ records: [heldClockDebt] }),
        recordsEditor,
        source: sourceOf({ documents: [debtDocument] }),
        store,
      },
      run: {
        ...request,
        report: { ...request.report, findings: [] },
        moved: [{ place: heldClockDebt.place, file: moved }],
      },
    });
    const recountsCalls = vi.mocked(recordsEditor.mapRecountsToDocuments).mock.calls;
    const addedCalls = vi.mocked(recordsEditor.documentsWithAdded).mock.calls;

    expect({
      recorded,
      repointed: recordsEditor.documentsWithRepointed.mock.calls,
      recounts: recountsCalls,
      added: addedCalls,
      stored: apply.mock.calls,
    }).toEqual({
      recorded: {
        outcome: "ok",
        value: NO_EFFECTS,
      },
      repointed: [
        [
          {
            documents: [debtDocument],
            repointings: [{ place: heldClockDebt.place, file: moved }],
          },
        ],
      ],
      recounts: [[{ documents: [repointedDocument], recounts: [] }]],
      added: [[{ documents: [repointedDocument], additions: [] }]],
      stored: [[{ edit: { write: [repointedDocument], remove: [] } }]],
    });
  });

  it("lowers each count the run reports as over-counted, with no new finding to record, writing the recounted document", () => {
    const files = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [orderFile, debtFile] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const debtDocument = createDebtDocument(debtFile);
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();
    const place: RecordPlace = { file: debtFile, index: 0 };
    const debt: StatedDebt = {
      kind: "debt",
      symptom: DATE_USED_DIRECTLY,
      reach: { reaches: "one-check", check: CLOCK_CHECK },
      file: orderFile,
      findings: 3,
      holding: { held: "stated" },
    };
    const recountedDocument: RecordsDocument = {
      file: debtFile,
      document: { version: 2, records: [CLOCK_DEBT_ENTRY] },
    };
    const recordsEditor = {
      ...createAddingEditor({ added: [] }),
      mapRecountsToDocuments: vi
        .fn<RecordsEditor["mapRecountsToDocuments"]>()
        .mockReturnValue({ outcome: "ok", value: [recountedDocument] }),
    };

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: readerHolding({ records: [{ place, record: debt }] }),
        recordsEditor,
        source: sourceOf({ documents: [debtDocument] }),
        store,
      },
      run: {
        ...request,
        report: {
          findings: [],
          answered: [],
          unrecorded: [],
          debtFindingCounts: createFindingCounts({ findings: [clockFinding] }),
          stale: [
            {
              kind: "record",
              record: { ...OVER_COUNTED, place, debt, recorded: 3, answered: 1 },
            },
          ],
          debtCounts: [],
        },
      },
    });
    const addedCalls = vi.mocked(recordsEditor.documentsWithAdded).mock.calls;

    expect({
      recorded,
      recounts: recordsEditor.mapRecountsToDocuments.mock.calls,
      added: addedCalls,
      stored: apply.mock.calls,
    }).toEqual({
      recorded: {
        outcome: "ok",
        value: { ...NO_EFFECTS, recounted: [{ place, debt, findings: 1 }] },
      },
      added: [[{ documents: [recountedDocument], additions: [] }]],
      recounts: [[{ documents: [debtDocument], recounts: [{ place, findings: 1 }] }]],
      stored: [[{ edit: { write: [recountedDocument], remove: [] } }]],
    });
  });

  it("writes what the run answers for a pair the comparison baselined on a touched file, saying the inline exceptions it holds", () => {
    const files = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [orderFile, debtFile] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const debtDocument = createDebtDocument(debtFile);
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();
    const place: RecordPlace = { file: debtFile, index: 0 };
    const debt: StatedDebt = {
      kind: "debt",
      symptom: DATE_USED_DIRECTLY,
      reach: { reaches: "one-check", check: CLOCK_CHECK },
      file: orderFile,
      findings: 1,
      holding: { held: "stated" },
    };
    const recordsEditor = {
      ...createAddingEditor({ added: [] }),
      mapRecountsToDocuments: vi
        .fn<RecordsEditor["mapRecountsToDocuments"]>()
        .mockReturnValue({ outcome: "ok", value: [debtDocument] }),
    };

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: readerHolding({ records: [{ place, record: debt }] }),
        recordsEditor,
        source: sourceOf({ documents: [debtDocument] }),
        store,
      },
      run: {
        ...request,
        report: {
          ...request.report,
          findings: [],
          debtCounts: [
            {
              place,
              debt,
              answered: 4,
              inlineExceptions: 2,
              checks: [{ check: clockFinding.check, answered: 4, inlineExceptions: 0 }],
            },
          ],
        },
        touched: { measured: "yes", paths: new Set([orderFile]) },
        baselined: [{ check: clockFinding.check, file: orderFile }],
      },
    });

    expect({
      recorded,
      recounts: recordsEditor.mapRecountsToDocuments.mock.calls,
      stored: apply.mock.calls.length,
    }).toEqual({
      recorded: {
        outcome: "ok",
        value: { ...NO_EFFECTS, recounted: [{ place, debt, findings: 4, held: 2 }] },
      },
      recounts: [[{ documents: [debtDocument], recounts: [{ place, findings: 4, held: 2 }] }]],
      stored: 1,
    });
  });

  it("counts new debt by the run's count of findings debt answers on its check and file, which can exceed its unanswered findings", () => {
    const files = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [orderFile, debtFile] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const debtDocument = createDebtDocument(debtFile);
    const request = createRequest(clockFinding);
    const { store } = storeOf();
    const recordsEditor = createAddingEditor({ added: [debtDocument] });
    const secondClock: CheckFinding = { ...clockFinding, anchor: { line: 30, column: 2 } };

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run: {
        ...request,
        report: {
          ...request.report,
          debtFindingCounts: createFindingCounts({ findings: [clockFinding, secondClock] }),
        },
      },
    });
    const addedCalls = vi.mocked(recordsEditor.documentsWithAdded).mock.calls;

    expect({ recorded, added: addedCalls }).toEqual({
      recorded: {
        outcome: "ok",
        value: {
          outcomes: [
            {
              ruleSet: TOOL_RULE_SET,
              address: "date-used-directly#clock-sources",
              file: orderFile,
              effect: "recorded",
              findings: 2,
            },
          ],
          recounted: [],
          unraised: [],
          increased: [],
        },
      },
      added: [
        [
          {
            documents: [],
            additions: [{ file: debtFile, entry: { ...CLOCK_DEBT_ENTRY, findings: 2 } }],
          },
        ],
      ],
    });
  });

  it("records debt for a finding answered only beside debt, by a carried authorised location bound to an outside party, so the count matches what the comparison observes", () => {
    const files = everyOk({
      entries: [ORDER_FILE, DEBT_FILE, LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [orderFile, debtFile, locationFile] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const debtDocument = createDebtDocument(debtFile);
    const request = createRequest(clockFinding);
    const { store } = storeOf();
    const recordsEditor = createAddingEditor({ added: [debtDocument] });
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
          entry: { kind: "authorised-location" },
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    };

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run: {
        ...request,
        report: {
          ...request.report,
          findings: [],
          answered: [{ finding: clockFinding, by: [carriedLocation] }],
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
            file: orderFile,
            effect: "recorded",
            findings: 1,
          },
        ],
        recounted: [],
        unraised: [],
        increased: [],
      },
    });
  });

  it("writes the run's count, which counts the inline disable the record will hold beside the finding, and says it holds it", () => {
    const files = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [orderFile, debtFile] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const debtDocument = createDebtDocument(debtFile);
    const request = createRequest(clockFinding);
    const { store } = storeOf();
    const recordsEditor = createAddingEditor({ added: [debtDocument] });
    const added = vi.mocked(recordsEditor.documentsWithAdded);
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

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run: {
        ...request,
        report: {
          ...request.report,
          unrecorded: [disable],
          debtFindingCounts: createFindingCounts({ findings: [clockFinding, disable] }),
        },
        runs: [{ ...walkerRun, coverableKinds: ["inline-disable"] }],
      },
    });

    expect({ recorded, added: added.mock.calls }).toEqual({
      recorded: {
        outcome: "ok",
        value: {
          ...NO_EFFECTS,
          outcomes: [
            {
              ruleSet: TOOL_RULE_SET,
              address: "date-used-directly#clock-sources",
              file: orderFile,
              effect: "recorded",
              findings: 2,
              held: 1,
            },
          ],
        },
      },
      added: [
        [
          {
            documents: [],
            additions: [{ file: debtFile, entry: { ...CLOCK_DEBT_ENTRY, findings: 2, held: 1 } }],
          },
        ],
      ],
    });
  });

  it("fails with the records-folder failure when the symptom's name cannot name a records file", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const clockFinding = createClockFinding(orderFile.value);
    const request = createRequest(clockFinding);
    const unnameable: Symptom = { ...DATE_USED_DIRECTLY, name: "Not A Name" };
    const recordsEditor = createAddingEditor({ added: [] });

    const recorded = recordDebt({
      ports: {
        catalogue: {
          ...REPORT_CATALOGUE,
          symptoms: [unnameable, CLAIMED_TYPE],
          checks: [{ ...CLOCK_CHECK, symptom: unnameable }, CAST_CHECK],
        },
        engines: createCheckEngines({
          catalogues: [{ checks: [{ ...CLOCK_CHECK, symptom: unnameable }, CAST_CHECK] }],
        }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store: storeOf().store,
      },
      run: {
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
    const clockFinding = createClockFinding(orderFile.value);
    const request = createRequest(clockFinding);
    const acme = { name: ruleSetNameOf("acme") };
    const teamSymptom: Symptom = { ...DATE_USED_DIRECTLY, ruleSet: acme };
    const recordsEditor = createAddingEditor({ added: [] });

    const recorded = recordDebt({
      ports: {
        catalogue: {
          ...REPORT_CATALOGUE,
          symptoms: [teamSymptom, CLAIMED_TYPE],
          checks: [{ ...CLOCK_CHECK, symptom: teamSymptom }, CAST_CHECK],
        },
        engines: createCheckEngines({
          catalogues: [{ checks: [{ ...CLOCK_CHECK, symptom: teamSymptom }, CAST_CHECK] }],
        }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store: storeOf().store,
      },
      run: {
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
            file: orderFile.value,
            effect: "recorded",
            findings: 1,
          },
        ],
        recounted: [],
        unraised: [],
        increased: [],
      },
    });
    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith(
      expect.objectContaining({
        additions: [
          { file: "hone-records/acme/debt/date-used-directly.json", entry: CLOCK_DEBT_ENTRY },
        ],
      }),
    );
  });

  it("prints a nested configuration result without writing debt the projection cannot apply", () => {
    const files = everyOk({
      entries: [ORDER_FILE, "src/orders", "src"] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [orderFile, folder, selectionFolder] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();
    const unprojected = { folder, selectionFolder };

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: createAddingEditor({ added: [] }),
        source: sourceOf({ documents: [] }),
        store,
      },
      run: {
        ...request,
        runs: [
          {
            mechanism: clockFinding.mechanism,
            nativeExceptions: [],
            coverableKinds: [],
            nestedConfigurations: [unprojected.selectionFolder],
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
            file: orderFile,
            effect: "nested-configuration",
            mechanism: clockFinding.mechanism,
            ...unprojected,
          },
        ],
        recounted: [],
        unraised: [],
        increased: [],
      },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("reads the held records from the source's documents, against the catalogue and no base", () => {
    const files = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [orderFile, debtFile] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const debtDocument = createDebtDocument(debtFile);
    const heldClockDebt = createHeldClockDebt({ debtFile, orderFile });
    const request = createRequest(clockFinding);
    const { store } = storeOf();
    const recordsReader = readerHolding({ records: [heldClockDebt] });

    recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader,
        recordsEditor: createAddingEditor({ added: [] }),
        source: sourceOf({ documents: [debtDocument] }),
        store,
      },
      run: request,
    });

    expect(recordsReader.recordsReadingOf).toHaveBeenCalledWith({
      documents: [debtDocument],
      catalogue: REPORT_CATALOGUE,
      base: { measured: "no", base: { state: "not-given" } },
    });
  });

  it("writes nothing the second time, when the first run's records are held", () => {
    const files = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [orderFile, debtFile] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const debtDocument = createDebtDocument(debtFile);
    const heldClockDebt = createHeldClockDebt({ debtFile, orderFile });
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: readerHolding({ records: [heldClockDebt] }),
        recordsEditor: createAddingEditor({ added: [] }),
        source: sourceOf({ documents: [debtDocument] }),
        store,
      },
      run: request,
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        outcomes: [
          {
            ruleSet: TOOL_RULE_SET,
            address: "date-used-directly#clock-sources",
            file: orderFile,
            effect: "already-recorded",
            heldIn: debtFile,
          },
        ],
        recounted: [],
        unraised: [],
        increased: [],
      },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("declines debt on a file the change created or changed when this run assesses forfeiture, as the check forfeits the same debt", () => {
    const files = everyOk({
      entries: [ORDER_FILE, NEW_FILE, TOUCHED_FILE] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [orderFile, newFile, touchedFile] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const newFileFinding = createClockFinding(newFile);
    const touchedFinding = createTouchedFinding(touchedFile);
    const newAndWebhookChanged = createNewAndWebhookChanged({ touchedFile, newFile });
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: createAddingEditor({ added: [] }),
        source: sourceOf({ documents: [] }),
        store,
      },
      run: {
        ...request,
        report: {
          ...request.report,
          findings: [newFileFinding, touchedFinding],
          debtFindingCounts: createFindingCounts({ findings: [newFileFinding, touchedFinding] }),
        },
        touched: newAndWebhookChanged,
      },
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        outcomes: [
          {
            ruleSet: TOOL_RULE_SET,
            address: "claimed-type#cast-expressions",
            file: touchedFile,
            effect: "touched",
            of: "finding",
          },
          {
            ruleSet: TOOL_RULE_SET,
            address: "date-used-directly#clock-sources",
            file: newFile,
            effect: "touched",
            of: "finding",
          },
        ],
        recounted: [],
        unraised: [],
        increased: [],
      },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("writes a changed file's debt under no-new-findings only while its check's total across the changed files stays at landing", () => {
    const files = everyOk({
      entries: [ORDER_FILE, NEW_FILE, TOUCHED_FILE, WEBHOOK_DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [orderFile, newFile, touchedFile, webhookDebtFile] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const newFileFinding = createClockFinding(newFile);
    const touchedFinding = createTouchedFinding(touchedFile);
    const webhookDebtDocument = createWebhookDebtDocument(webhookDebtFile);
    const request = createRequest(clockFinding);
    const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landingRevisionCommit.outcome === "ok");
    const { apply, store } = storeOf();
    const recordsEditor = createAddingEditor({ added: [webhookDebtDocument] });
    const run: RecordDebtRequest = {
      ...request,
      report: {
        ...request.report,
        findings: [newFileFinding, touchedFinding],
        debtFindingCounts: createFindingCounts({ findings: [newFileFinding, touchedFinding] }),
      },
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([touchedFile, newFile]),
        landingRevision: landingRevisionCommit.value,
      },
      changed: new Set([touchedFile, newFile]),
      totals: [
        { check: touchedFinding.check, landing: 1, observed: 1, files: [touchedFile] },
        { check: newFileFinding.check, landing: 0, observed: 1, files: [newFile] },
      ],
    };

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run,
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        ...NO_EFFECTS,
        outcomes: [
          {
            ruleSet: TOOL_RULE_SET,
            address: "claimed-type#cast-expressions",
            file: touchedFile,
            effect: "recorded",
            findings: 1,
          },
          {
            ruleSet: TOOL_RULE_SET,
            address: "date-used-directly#clock-sources",
            file: newFile,
            effect: "touched",
            of: "finding",
          },
        ],
        increased: [{ check: newFileFinding.check, files: [newFile], ceiling: 0, observed: 1 }],
      },
    });
    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith(
      expect.objectContaining({
        additions: [{ file: webhookDebtFile, entry: WEBHOOK_DEBT_ENTRY }],
      }),
    );
    expect(apply).toHaveBeenCalledWith({ edit: { write: [webhookDebtDocument], remove: [] } });
  });

  it("names each check whose total across the changed files grew past landing under no-new-findings, writing nothing, when debt answers every finding", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const clockFinding = createClockFinding(orderFile.value);
    const request = createRequest(clockFinding);
    const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landingRevisionCommit.outcome === "ok");
    const { apply, store } = storeOf();
    const run: RecordDebtRequest = {
      ...request,
      report: { ...request.report, findings: [] },
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([orderFile.value]),
        landingRevision: landingRevisionCommit.value,
      },
      changed: new Set([orderFile.value]),
      totals: [
        {
          check: "date-used-directly#clock-sources",
          landing: 4,
          observed: 5,
          files: [orderFile.value],
        },
        {
          check: "claimed-type#cast-expressions",
          landing: 2,
          observed: 2,
          files: [orderFile.value],
        },
      ],
    };

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: createAddingEditor({ added: [] }),
        source: sourceOf({ documents: [] }),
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
          unraised: [],
          increased: [
            {
              check: "date-used-directly#clock-sources",
              files: [orderFile.value],
              ceiling: 4,
              observed: 5,
            },
          ],
        },
      },
      stored: [],
    });
  });

  it("writes debt on a file the change changed when another run assesses forfeiture, as the check answers the finding by it", () => {
    const files = everyOk({
      entries: [ORDER_FILE, TOUCHED_FILE, WEBHOOK_DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [orderFile, touchedFile, webhookDebtFile] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const touchedFinding = createTouchedFinding(touchedFile);
    const webhookDebtDocument = createWebhookDebtDocument(webhookDebtFile);
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();
    const recordsEditor = createAddingEditor({ added: [webhookDebtDocument] });

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run: {
        ...request,
        report: {
          ...request.report,
          findings: [touchedFinding],
          debtFindingCounts: createFindingCounts({ findings: [touchedFinding] }),
        },
        touched: LEFT_TO_ANOTHER_RUN,
      },
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        outcomes: [
          {
            ruleSet: TOOL_RULE_SET,
            address: "claimed-type#cast-expressions",
            file: touchedFile,
            effect: "recorded",
            findings: 1,
          },
        ],
        recounted: [],
        unraised: [],
        increased: [],
      },
    });
    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith(
      expect.objectContaining({
        documents: [],
        additions: [{ file: webhookDebtFile, entry: WEBHOOK_DEBT_ENTRY }],
      }),
    );
    expect(apply).toHaveBeenCalledWith({ edit: { write: [webhookDebtDocument], remove: [] } });
  });

  it("gives a line to a finding it cannot record debt for, and records the others", () => {
    const files = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [orderFile, debtFile] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const uncataloguedFinding = createUncataloguedFinding(orderFile);
    const debtDocument = createDebtDocument(debtFile);
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();
    const recordsEditor = createAddingEditor({ added: [debtDocument] });

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run: {
        ...request,
        report: {
          ...request.report,
          findings: [uncataloguedFinding, clockFinding],
          debtFindingCounts: createFindingCounts({
            findings: [uncataloguedFinding, clockFinding],
          }),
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
            file: orderFile,
            effect: "recorded",
            findings: 1,
          },
          {
            address: "unknown-symptom#nowhere",
            file: orderFile,
            effect: "unrecordable",
            because: { kind: "no-check" },
          },
        ],
        recounted: [],
        unraised: [],
        increased: [],
      },
    });
    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith(
      expect.objectContaining({
        documents: [],
        additions: [{ file: debtFile, entry: CLOCK_DEBT_ENTRY }],
      }),
    );
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it("writes nothing when every finding is one it cannot record debt for", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const clockFinding = createClockFinding(orderFile.value);
    const uncataloguedFinding = createUncataloguedFinding(orderFile.value);
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();
    const recordsEditor = createAddingEditor({ added: [] });

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run: {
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
            file: orderFile.value,
            effect: "unrecordable",
            because: { kind: "no-check" },
          },
        ],
        recounted: [],
        unraised: [],
        increased: [],
      },
    });
    expect(recordsEditor.documentsWithAdded).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it("writes nothing, reads nothing and prints nothing when the run left nothing unanswered", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const clockFinding = createClockFinding(orderFile.value);
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();
    const source = sourceOf({ documents: [] });

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: createAddingEditor({ added: [] }),
        source,
        store,
      },
      run: { ...request, report: { ...request.report, findings: [] } },
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: NO_EFFECTS,
    });
    expect(source.read).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it("lowers an over-counted record without a base when nothing else is to be recorded, since lowering needs no touched set", () => {
    const files = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [orderFile, debtFile] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const debtDocument = createDebtDocument(debtFile);
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();
    const counted: { readonly place: RecordPlace; readonly debt: StatedDebt } = {
      place: { file: debtFile, index: 0 },
      debt: {
        kind: "debt",
        symptom: DATE_USED_DIRECTLY,
        reach: { reaches: "one-check", check: CLOCK_CHECK },
        file: orderFile,
        findings: 2,
        holding: { held: "stated" },
      },
    };
    const recountedDocument: RecordsDocument = {
      file: debtFile,
      document: { version: 2, records: [CLOCK_DEBT_ENTRY] },
    };
    const recordsEditor = {
      ...createAddingEditor({ added: [] }),
      mapRecountsToDocuments: vi
        .fn<RecordsEditor["mapRecountsToDocuments"]>()
        .mockReturnValue({ outcome: "ok", value: [recountedDocument] }),
    };

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [debtDocument] }),
        store,
      },
      run: {
        ...request,
        report: {
          findings: [],
          answered: [],
          unrecorded: [],
          stale: [
            {
              kind: "record",
              record: { ...OVER_COUNTED, ...counted, recorded: 2, answered: 1 },
            },
          ],
          debtCounts: [{ ...counted, ...CLOCK_ANSWERED_ONCE }],
          debtFindingCounts: createFindingCounts({ findings: [clockFinding] }),
        },
        touched: UNMEASURED,
      },
    });

    expect({ recorded, stored: apply.mock.calls }).toEqual({
      recorded: {
        outcome: "ok",
        value: { ...NO_EFFECTS, recounted: [{ ...counted, findings: 1 }] },
      },
      stored: [[{ edit: { write: [recountedDocument], remove: [] } }]],
    });
  });

  it("replaces whole-symptom debt on an untouched file with counted debt per check under no-new-findings, adding them and removing it", () => {
    const files = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [orderFile, debtFile] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const debtDocument = createDebtDocument(debtFile);
    const wholeClockCount = createWholeClockCount({ debtFile, orderFile });
    const wholeClockReplaced = createWholeClockReplaced(wholeClockCount);
    const clockSourcesAddition = createClockSourcesAddition(debtFile);
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();
    const landing = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landing.outcome === "ok");
    const recordsEditor = {
      ...createAddingEditor({ added: [debtDocument] }),
      documentsWithRemoved: vi
        .fn<RecordsEditor["documentsWithRemoved"]>()
        .mockReturnValue({ outcome: "ok", value: { write: [debtDocument], remove: [] } }),
    };

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [debtDocument] }),
        store,
      },
      run: {
        ...request,
        report: { ...request.report, findings: [], debtCounts: [wholeClockCount] },
        touched: { measured: "pinned-ancestor", paths: new Set(), landingRevision: landing.value },
      },
    });
    const added = vi.mocked(recordsEditor.documentsWithAdded).mock.calls;
    const removed = vi.mocked(recordsEditor.documentsWithRemoved).mock.calls;

    expect({ recorded, added, removed, stored: apply.mock.calls }).toEqual({
      recorded: {
        outcome: "ok",
        value: { ...NO_EFFECTS, recounted: [wholeClockReplaced] },
      },
      added: [[{ documents: [debtDocument], additions: [clockSourcesAddition] }]],
      removed: [[{ documents: [debtDocument], places: [wholeClockCount.place] }]],
      stored: [[{ edit: { write: [debtDocument], remove: [] } }]],
    });
  });

  it("fails with git's own words when the run could not measure the change", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const clockFinding = createClockFinding(orderFile.value);
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: createAddingEditor({ added: [] }),
        source: sourceOf({ documents: [] }),
        store,
      },
      run: { ...request, touched: UNMEASURED },
    });

    expect(recorded).toEqual({
      outcome: "failed",
      error: { kind: "git-failed", detail: "bad revision" },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("fails naming the revision that shares no history with HEAD", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const clockFinding = createClockFinding(orderFile.value);
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: createAddingEditor({ added: [] }),
        source: sourceOf({ documents: [] }),
        store,
      },
      run: {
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

  it("fails asking for a base when the run was given none", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const clockFinding = createClockFinding(orderFile.value);
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: createAddingEditor({ added: [] }),
        source: sourceOf({ documents: [] }),
        store,
      },
      run: { ...request, touched: { measured: "no", base: { state: "not-given" } } },
    });

    expect({ recorded, stored: apply.mock.calls }).toEqual({
      recorded: { outcome: "failed", error: { kind: "base-required" } },
      stored: [],
    });
  });

  it("fails, without writing, when hone-records holds a file it cannot read as records", () => {
    const files = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [orderFile, debtFile] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const notARecordsDocument = createNotARecordsDocument(debtFile);
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();

    const recorded = recordDebt({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: {
          recordsReadingOf: vi
            .fn<RecordsReader["recordsReadingOf"]>()
            .mockReturnValue({ outcome: "failed", error: notARecordsDocument }),
        },
        recordsEditor: createAddingEditor({ added: [] }),
        source: sourceOf({ documents: [{ file: debtFile, document: { records: [] } }] }),
        store,
      },
      run: request,
    });

    expect(recorded).toEqual({
      outcome: "failed",
      error: { kind: "records-documents", refusals: notARecordsDocument },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("passes on the failure of the store that could not write", () => {
    const files = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [orderFile, debtFile] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const debtDocument = createDebtDocument(debtFile);
    const request = createRequest(clockFinding);
    const { apply, store } = storeOf();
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
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: createAddingEditor({ added: [debtDocument] }),
        source: sourceOf({ documents: [] }),
        store,
      },
      run: request,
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
});

const createPaidDebt = (request: {
  readonly debtFile: RepoPath;
  readonly orderFile: RepoPath;
}): PlacedRecord => ({
  place: { file: request.debtFile, index: 0 },
  record: {
    kind: "debt",
    symptom: DATE_USED_DIRECTLY,
    reach: WHOLE_SYMPTOM,
    file: request.orderFile,
    holding: { held: "stated" },
  },
});

const createStaleLocation = (request: {
  readonly locationFile: RepoPath;
  readonly newFile: RepoPath;
}): PlacedRecord => ({
  place: { file: request.locationFile, index: 0 },
  record: {
    kind: "authorised-location",
    symptom: DATE_USED_DIRECTLY,
    reach: { reaches: "one-check", check: CLOCK_CHECK },
    file: request.newFile,
    holding: {
      binding: {},
      held: "stated",
      owing: {
        matches: "not-the-catalogue",
        note: {
          kind: "unknown-case",
          case: "gives-a-value-its-type",
          owes: "declared-not-asserted",
        },
      },
      whyChain: {
        whys: [
          { why: "Why one?", because: "Because one.", evidence: "src/one.ts:1" },
          { why: "Why two?", because: "Because two.", evidence: "src/two.ts:2" },
          { why: "Why three?", because: "Because three.", evidence: "src/three.ts:3" },
          { why: "Why four?", because: "Because four.", evidence: "src/four.ts:4" },
          { why: "Why five?", because: "Because five.", evidence: "src/five.ts:5" },
        ],
        rootCause: "The root.",
        rootEvidence: "`git grep root` shows src/root.ts:9",
        readback: "The root, therefore five.",
        owner: "capture 01a0b421",
      },
    },
  },
});

describe("hone prune-debt over a run's paid, stale and forfeited debt", () => {
  it("removes exactly the debt the report listed, from the document that holds it", () => {
    const files = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [orderFile, debtFile] = files.value;
    const debtDocument = createDebtDocument(debtFile);
    const paidDebt = createPaidDebt({ debtFile, orderFile });
    const { apply, store } = storeOf();
    const recordsEditor = createRemovingEditor({
      edit: { write: [], remove: [debtFile] },
      recounted: [],
    });

    const pruned = pruneDebt({
      ports: { recordsEditor, source: sourceOf({ documents: [debtDocument] }), store },
      report: {
        paid: [{ debt: paidDebt, answeredBy: [] }],
        stale: [],
        forfeited: [],
        debtCounts: [],
      },
      touched: NOTHING_CHANGED,
      baselined: [],
    });

    expect(pruned).toMatchObject({
      outcome: "ok",
      value: {
        debts: {
          removed: [{ place: { file: debtFile, index: 0 }, reason: "paid" }],
          recounted: [],
          unraised: [],
        },
        records: [],
      },
    });
    expect(recordsEditor.documentsWithRemoved).toHaveBeenCalledWith({
      documents: [debtDocument],
      places: [{ file: debtFile, index: 0 }],
    });
    expect(apply).toHaveBeenCalledWith({ edit: { write: [], remove: [debtFile] } });
  });

  it("removes a stale authorised location in the same edit as the debt, giving it back beside the debt", () => {
    const files = everyOk({
      entries: [ORDER_FILE, NEW_FILE, DEBT_FILE, LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [orderFile, newFile, debtFile, locationFile] = files.value;
    const debtDocument = createDebtDocument(debtFile);
    const paidDebt = createPaidDebt({ debtFile, orderFile });
    const staleLocation = createStaleLocation({ locationFile, newFile });
    const { apply, store } = storeOf();
    const recordsEditor = createRemovingEditor({
      edit: { write: [], remove: [debtFile, locationFile] },
      recounted: [],
    });

    const pruned = pruneDebt({
      ports: { recordsEditor, source: sourceOf({ documents: [debtDocument] }), store },
      report: {
        paid: [{ debt: paidDebt, answeredBy: [] }],
        stale: [{ kind: "record", record: { placed: staleLocation, reason: "file-gone" } }],
        forfeited: [],
        debtCounts: [],
      },
      touched: NOTHING_CHANGED,
      baselined: [],
    });
    const removedFromCalls = vi.mocked(recordsEditor.documentsWithRemoved).mock.calls;

    expect({
      pruned,
      removedFrom: removedFromCalls,
      applied: apply.mock.calls,
    }).toEqual({
      pruned: {
        outcome: "ok",
        value: {
          debts: {
            removed: [{ place: paidDebt.place, debt: paidDebt.record, reason: "paid" }],
            recounted: [],
            unraised: [],
          },
          records: [{ placed: staleLocation, reason: "file-gone" }],
        },
      },
      removedFrom: [
        [{ documents: [debtDocument], places: [paidDebt.place, staleLocation.place] }],
      ],
      applied: [[{ edit: { write: [], remove: [debtFile, locationFile] } }]],
    });
  });

  it("writes nothing when the report lists nothing to remove", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debtDocument = createDebtDocument(debtFile.value);
    const { apply, store } = storeOf();
    const recordsEditor = createRemovingEditor({
      edit: { write: [], remove: [] },
      recounted: [],
    });

    const pruned = pruneDebt({
      ports: { recordsEditor, source: sourceOf({ documents: [debtDocument] }), store },
      report: { paid: [], stale: [], forfeited: [], debtCounts: [] },
      touched: NOTHING_CHANGED,
      baselined: [],
    });

    expect(pruned).toEqual({
      outcome: "ok",
      value: { debts: { removed: [], recounted: [], unraised: [] }, records: [] },
    });
    expect(recordsEditor.documentsWithRemoved).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it("lowers the count of debt the run reports as over-counted, writing the recounted document", () => {
    const files = everyOk({
      entries: [ORDER_FILE, NEW_FILE, TOUCHED_FILE, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [orderFile, newFile, touchedFile, debtFile] = files.value;
    const debtDocument = createDebtDocument(debtFile);
    const newAndWebhookChanged = createNewAndWebhookChanged({ touchedFile, newFile });
    const { apply, store } = storeOf();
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
    const recountedDocument: RecordsDocument = {
      file: debtFile,
      document: { version: 2, records: [{ ...CLOCK_DEBT_ENTRY, findings: 1 }] },
    };
    const recordsEditor = createRemovingEditor({
      edit: { write: [], remove: [] },
      recounted: [recountedDocument],
    });

    const pruned = pruneDebt({
      ports: { recordsEditor, source: sourceOf({ documents: [debtDocument] }), store },
      report: {
        paid: [],
        forfeited: [],
        stale: [
          {
            kind: "record",
            record: { ...OVER_COUNTED, ...counted, recorded: 3, answered: 1 },
          },
        ],
        debtCounts: [{ ...counted, ...CLOCK_ANSWERED_ONCE }],
      },
      touched: newAndWebhookChanged,
      baselined: [],
    });

    expect(pruned).toEqual({
      outcome: "ok",
      value: {
        debts: {
          removed: [],
          recounted: [{ place: counted.place, debt: counted.debt, findings: 1 }],
          unraised: [],
        },
        records: [],
      },
    });
    expect(recordsEditor.mapRecountsToDocuments).toHaveBeenCalledWith({
      documents: [debtDocument],
      recounts: [{ place: counted.place, findings: 1 }],
    });
    expect(apply).toHaveBeenCalledWith({ edit: { write: [recountedDocument], remove: [] } });
  });

  it("raises a count of 0 by the inline exception its debt holds on an untouched file, writing held, and gives back the one it leaves on a touched file", () => {
    const files = everyOk({
      entries: [ORDER_FILE, NEW_FILE, TOUCHED_FILE, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [orderFile, newFile, touchedFile, debtFile] = files.value;
    const debtDocument = createDebtDocument(debtFile);
    const newAndWebhookChanged = createNewAndWebhookChanged({ touchedFile, newFile });
    const { apply, store } = storeOf();
    const debt: StatedDebt = {
      kind: "debt",
      symptom: DATE_USED_DIRECTLY,
      reach: { reaches: "one-check", check: CLOCK_CHECK },
      file: orderFile,
      holding: { held: "stated" },
      findings: 0,
    };
    const untouched = { place: { file: debtFile, index: 0 }, debt };
    const touched = { place: { file: debtFile, index: 1 }, debt: { ...debt, file: touchedFile } };
    const raisedDocument: RecordsDocument = {
      file: debtFile,
      document: { version: 2, records: [CLOCK_DEBT_ENTRY] },
    };
    const recordsEditor = createRemovingEditor({
      edit: { write: [], remove: [] },
      recounted: [raisedDocument],
    });
    const recount = vi.mocked(recordsEditor.mapRecountsToDocuments);
    const checks = [
      { check: "date-used-directly#clock-sources", answered: 1, inlineExceptions: 1 },
    ] as const;

    const pruned = pruneDebt({
      ports: { recordsEditor, source: sourceOf({ documents: [debtDocument] }), store },
      report: {
        paid: [],
        forfeited: [],
        stale: [],
        debtCounts: [
          { ...untouched, answered: 1, inlineExceptions: 1, checks },
          { ...touched, answered: 1, inlineExceptions: 1, checks },
        ],
      },
      touched: newAndWebhookChanged,
      baselined: [],
    });

    expect({ pruned, recounts: recount.mock.calls, stored: apply.mock.calls }).toEqual({
      pruned: {
        outcome: "ok",
        value: {
          debts: {
            removed: [],
            recounted: [{ ...untouched, findings: 1, held: 1, raisedFrom: 0 }],
            unraised: [
              { ...touched, answered: 1, inlineExceptions: 1, recorded: 0, because: "touched" },
            ],
          },
          records: [],
        },
      },
      recounts: [
        [
          {
            documents: [debtDocument],
            recounts: [{ place: untouched.place, findings: 1, held: 1 }],
          },
        ],
      ],
      stored: [[{ edit: { write: [raisedDocument], remove: [] } }]],
    });
  });

  it("raises the count of a pair the comparison baselined on a touched file to what the run answers, saying the inline exceptions it holds", () => {
    const files = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [orderFile, debtFile] = files.value;
    const clockFinding = createClockFinding(orderFile);
    const debtDocument = createDebtDocument(debtFile);
    const { apply, store } = storeOf();
    const place: RecordPlace = { file: debtFile, index: 0 };
    const debt: StatedDebt = {
      kind: "debt",
      symptom: DATE_USED_DIRECTLY,
      reach: { reaches: "one-check", check: CLOCK_CHECK },
      file: orderFile,
      holding: { held: "stated" },
      findings: 1,
    };
    const recordsEditor = createRemovingEditor({
      edit: { write: [], remove: [] },
      recounted: [debtDocument],
    });
    const mapRecountsToDocuments = vi.mocked(recordsEditor.mapRecountsToDocuments);

    const pruned = pruneDebt({
      ports: { recordsEditor, source: sourceOf({ documents: [debtDocument] }), store },
      report: {
        paid: [],
        forfeited: [],
        stale: [],
        debtCounts: [
          {
            place,
            debt,
            answered: 4,
            inlineExceptions: 2,
            checks: [{ check: clockFinding.check, answered: 4, inlineExceptions: 0 }],
          },
        ],
      },
      touched: { measured: "yes", paths: new Set([orderFile]) },
      baselined: [{ check: clockFinding.check, file: orderFile }],
    });

    expect({
      pruned,
      recounts: mapRecountsToDocuments.mock.calls,
      stored: apply.mock.calls,
    }).toEqual({
      pruned: {
        outcome: "ok",
        value: {
          debts: { removed: [], recounted: [{ place, debt, findings: 4, held: 2 }], unraised: [] },
          records: [],
        },
      },
      recounts: [[{ documents: [debtDocument], recounts: [{ place, findings: 4, held: 2 }] }]],
      stored: [[{ edit: { write: [debtDocument], remove: [] } }]],
    });
  });

  it("replaces whole-symptom debt on an untouched file under no-new-findings, adding the counted debt and removing the record", () => {
    const files = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [orderFile, debtFile] = files.value;
    const debtDocument = createDebtDocument(debtFile);
    const wholeClockCount = createWholeClockCount({ debtFile, orderFile });
    const wholeClockReplaced = createWholeClockReplaced(wholeClockCount);
    const clockSourcesAddition = createClockSourcesAddition(debtFile);
    const { apply, store } = storeOf();
    const landing = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landing.outcome === "ok");
    const recordsEditor = {
      ...createRemovingEditor({
        edit: { write: [debtDocument], remove: [] },
        recounted: [],
      }),
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [debtDocument] }),
    };

    const pruned = pruneDebt({
      ports: { recordsEditor, source: sourceOf({ documents: [debtDocument] }), store },
      report: { paid: [], forfeited: [], stale: [], debtCounts: [wholeClockCount] },
      touched: { measured: "pinned-ancestor", paths: new Set(), landingRevision: landing.value },
      baselined: [],
    });
    const added = vi.mocked(recordsEditor.documentsWithAdded).mock.calls;
    const removed = vi.mocked(recordsEditor.documentsWithRemoved).mock.calls;

    expect({ pruned, added, removed, stored: apply.mock.calls }).toEqual({
      pruned: {
        outcome: "ok",
        value: {
          debts: { removed: [], recounted: [wholeClockReplaced], unraised: [] },
          records: [],
        },
      },
      added: [[{ documents: [debtDocument], additions: [clockSourcesAddition] }]],
      removed: [[{ documents: [debtDocument], places: [wholeClockCount.place] }]],
      stored: [[{ edit: { write: [debtDocument], remove: [] } }]],
    });
  });

  it("adds the counted debt replacing whole-symptom debt with held where its check's count includes inline exceptions", () => {
    const files = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [orderFile, debtFile] = files.value;
    const debtDocument = createDebtDocument(debtFile);
    const wholeClockCount = createWholeClockCount({ debtFile, orderFile });
    const clockSourcesAddition = createClockSourcesAddition(debtFile);
    const { store } = storeOf();
    const landing = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landing.outcome === "ok");
    const recordsEditor = createRemovingEditor({
      edit: { write: [debtDocument], remove: [] },
      recounted: [],
    });
    const count: DebtCount = {
      ...wholeClockCount,
      inlineExceptions: 1,
      checks: [{ check: "date-used-directly#clock-sources", answered: 1, inlineExceptions: 1 }],
    };

    pruneDebt({
      ports: { recordsEditor, source: sourceOf({ documents: [debtDocument] }), store },
      report: { paid: [], forfeited: [], stale: [], debtCounts: [count] },
      touched: { measured: "pinned-ancestor", paths: new Set(), landingRevision: landing.value },
      baselined: [],
    });
    const added = vi.mocked(recordsEditor.documentsWithAdded).mock.calls;

    expect(added).toEqual([
      [
        {
          documents: [debtDocument],
          additions: [
            {
              ...clockSourcesAddition,
              entry: { ...clockSourcesAddition.entry, held: 1 },
            },
          ],
        },
      ],
    ]);
  });

  it("recounts before removing, handing the removal the recounted documents, and applies the edit once", () => {
    const files = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [orderFile, debtFile] = files.value;
    const debtDocument = createDebtDocument(debtFile);
    const paidDebt = createPaidDebt({ debtFile, orderFile });
    const { apply, store } = storeOf();
    const counted: { readonly place: RecordPlace; readonly debt: StatedDebt } = {
      place: { file: debtFile, index: 1 },
      debt: {
        kind: "debt",
        symptom: DATE_USED_DIRECTLY,
        reach: WHOLE_SYMPTOM,
        file: orderFile,
        holding: { held: "stated" },
        findings: 3,
      },
    };
    const recountedDocument: RecordsDocument = {
      file: debtFile,
      document: { version: 2, records: [CLOCK_DEBT_ENTRY, { ...CLOCK_DEBT_ENTRY, findings: 1 }] },
    };
    const removedDocument: RecordsDocument = {
      file: debtFile,
      document: { version: 2, records: [{ ...CLOCK_DEBT_ENTRY, findings: 1 }] },
    };
    const recordsEditor = createRemovingEditor({
      edit: { write: [removedDocument], remove: [] },
      recounted: [recountedDocument],
    });

    const pruned = pruneDebt({
      ports: { recordsEditor, source: sourceOf({ documents: [debtDocument] }), store },
      report: {
        paid: [{ debt: paidDebt, answeredBy: [] }],
        forfeited: [],
        stale: [
          {
            kind: "record",
            record: { ...OVER_COUNTED, ...counted, recorded: 3, answered: 1 },
          },
        ],
        debtCounts: [{ ...counted, ...CLOCK_ANSWERED_ONCE }],
      },
      touched: NOTHING_CHANGED,
      baselined: [],
    });
    const removedFromCalls = vi.mocked(recordsEditor.documentsWithRemoved).mock.calls;

    expect({
      pruned,
      removedFrom: removedFromCalls,
      applied: apply.mock.calls,
    }).toEqual({
      pruned: {
        outcome: "ok",
        value: {
          debts: {
            removed: [{ place: paidDebt.place, debt: paidDebt.record, reason: "paid" }],
            recounted: [{ place: counted.place, debt: counted.debt, findings: 1 }],
            unraised: [],
          },
          records: [],
        },
      },
      removedFrom: [[{ documents: [recountedDocument], places: [paidDebt.place] }]],
      applied: [[{ edit: { write: [removedDocument], remove: [] } }]],
    });
  });
});

const createHeldPlace = (file: RepoPath): RecordPlace => ({ file, index: 1 });

const createHeldLocation = (request: {
  readonly authorisedFile: RepoPath;
  readonly touchedFile: RepoPath;
}): PlacedRecord => ({
  place: createHeldPlace(request.authorisedFile),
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
        case: GIVES_A_VALUE_ITS_TYPE,
        owes: { kind: "rule", rule: DECLARED_NOT_ASSERTED },
      },
      whyChain: { ...CAUSAL_WHY_CHAIN, rootEvidence: "an earlier grep" },
    },
  },
});

const createGivenLocation = (request: {
  readonly authorisedFile: RepoPath;
  readonly touchedFile: RepoPath;
}): PlacedRecord => ({
  place: createHeldPlace(request.authorisedFile),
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
        case: GIVES_A_VALUE_ITS_TYPE,
        owes: { kind: "rule", rule: DECLARED_NOT_ASSERTED },
      },
      whyChain: CAUSAL_WHY_CHAIN,
    },
  },
});

const createAuthorise = (touchedFile: RepoPath): AuthoriseRequest => ({
  answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  file: touchedFile,
  case: "gives-a-value-its-type",
  owes: "declared-not-asserted",
  whys: CAUSAL_WHY_CHAIN.whys,
  rootCause: CAUSAL_WHY_CHAIN.rootCause,
  rootEvidence: CAUSAL_WHY_CHAIN.rootEvidence,
  readback: CAUSAL_WHY_CHAIN.readback,
  owner: CAUSAL_WHY_CHAIN.owner,
});

const createAuthorisedDocument = (file: RepoPath): RecordsDocument => ({
  file,
  document: {
    version: 2,
    records: [
      {
        answers: "claimed-type",
        file: TOUCHED_FILE,
        case: "gives-a-value-its-type",
        owes: "declared-not-asserted",
        whyChain: {
          whys: CAUSAL_WHY_CHAIN.whys,
          rootCause: CAUSAL_WHY_CHAIN.rootCause,
          rootEvidence: CAUSAL_WHY_CHAIN.rootEvidence,
          readback: CAUSAL_WHY_CHAIN.readback,
          owner: CAUSAL_WHY_CHAIN.owner,
        },
      },
    ],
  },
});

describe("hone authorise over the person's arguments", () => {
  it("writes the one record when the reading accepts it", () => {
    const files = everyOk({
      entries: [TOUCHED_FILE, AUTHORISED_FILE] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [touchedFile, authorisedFile] = files.value;
    const authorise = createAuthorise(touchedFile);
    const authorisedDocument = createAuthorisedDocument(authorisedFile);
    const { apply, store } = storeOf();
    const authorised = authoriseOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: createAddingEditor({ added: [authorisedDocument] }),
        source: sourceOf({ documents: [] }),
        store,
      },
      intent: "add",
      request: authorise,
    });

    expect(authorised).toEqual({
      outcome: "ok",
      value: {
        intent: "add",
        authorising: { judged: "accepted", edit: { write: [authorisedDocument], remove: [] } },
      },
    });
    expect(apply).toHaveBeenCalledWith({ edit: { write: [authorisedDocument], remove: [] } });
  });

  it("writes nothing when the reading refuses the chain", () => {
    const files = everyOk({
      entries: [TOUCHED_FILE, AUTHORISED_FILE] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [touchedFile, authorisedFile] = files.value;
    const authorise = createAuthorise(touchedFile);
    const authorisedDocument = createAuthorisedDocument(authorisedFile);
    const { apply, store } = storeOf();
    const authorised = authoriseOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        recordsReader: readerRefusing({
          refused: [
            {
              place: { file: authorisedFile, index: 0 },
              refusals: [
                {
                  kind: "form-refused",
                  issues: [{ path: ["whyChain", "rootCause"], message: "too short" }],
                },
              ],
            },
          ],
        }),
        recordsEditor: createAuthorisingEditor({
          added: [authorisedDocument],
          place: { file: authorisedFile, index: 0 },
        }),
        source: sourceOf({ documents: [] }),
        store,
      },
      intent: "add",
      request: { ...authorise, rootCause: "no" },
    });

    expect(authorised).toMatchObject({
      outcome: "ok",
      value: { intent: "add", authorising: { judged: "refused" } },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("writes nothing for a record already held", () => {
    const files = everyOk({
      entries: [TOUCHED_FILE, AUTHORISED_FILE] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [touchedFile, authorisedFile] = files.value;
    const authorise = createAuthorise(touchedFile);
    const authorisedDocument = createAuthorisedDocument(authorisedFile);
    const { apply, store } = storeOf();
    const authorised = authoriseOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        recordsReader: readerRefusing({
          refused: [
            {
              place: { file: authorisedFile, index: 0 },
              refusals: [{ kind: "duplicate", of: { file: authorisedFile, index: 1 } }],
            },
          ],
        }),
        recordsEditor: createAuthorisingEditor({
          added: [authorisedDocument],
          place: { file: authorisedFile, index: 0 },
        }),
        source: sourceOf({ documents: [authorisedDocument] }),
        store,
      },
      intent: "add",
      request: authorise,
    });

    expect(authorised).toEqual({
      outcome: "ok",
      value: { intent: "add", authorising: { judged: "already-held", heldIn: authorisedFile } },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("with the intent to repoint, writes the held location with only its evidence replaced", () => {
    const files = everyOk({
      entries: [TOUCHED_FILE, AUTHORISED_FILE] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [touchedFile, authorisedFile] = files.value;
    const heldPlace = createHeldPlace(authorisedFile);
    const heldLocation = createHeldLocation({ authorisedFile, touchedFile });
    const givenLocation = createGivenLocation({ authorisedFile, touchedFile });
    const authorise = createAuthorise(touchedFile);
    const authorisedDocument = createAuthorisedDocument(authorisedFile);
    const { apply, store } = storeOf();
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            records: [heldLocation],
            refused: [
              {
                place: { file: authorisedFile, index: 0 },
                refusals: [{ kind: "duplicate", of: heldPlace }],
              },
            ],
            notes: [],
            base: { measured: "no", base: { state: "not-given" } },
          },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            records: [givenLocation],
            refused: [],
            notes: [],
            base: { measured: "no", base: { state: "not-given" } },
          },
        }),
    };

    const authorised = authoriseOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        recordsReader,
        recordsEditor: createAuthorisingEditor({
          added: [authorisedDocument],
          place: { file: authorisedFile, index: 0 },
        }),
        source: sourceOf({ documents: [authorisedDocument] }),
        store,
      },
      intent: "repoint",
      request: authorise,
    });

    expect(authorised).toEqual({
      outcome: "ok",
      value: {
        intent: "repoint",
        repointing: {
          judged: "repointed",
          edit: { write: [authorisedDocument], remove: [] },
          place: heldPlace,
        },
      },
    });
    expect(apply).toHaveBeenCalledWith({ edit: { write: [authorisedDocument], remove: [] } });
  });

  it("with the intent to repoint, writes nothing when no location with that identity is held", () => {
    const files = everyOk({
      entries: [TOUCHED_FILE, AUTHORISED_FILE] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [touchedFile, authorisedFile] = files.value;
    const authorise = createAuthorise(touchedFile);
    const authorisedDocument = createAuthorisedDocument(authorisedFile);
    const { apply, store } = storeOf();

    const authorised = authoriseOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: createAddingEditor({ added: [authorisedDocument] }),
        source: sourceOf({ documents: [] }),
        store,
      },
      intent: "repoint",
      request: authorise,
    });

    expect(authorised).toEqual({
      outcome: "ok",
      value: { intent: "repoint", repointing: { judged: "not-held" } },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("fails, without reading, when the records folder cannot be read", () => {
    const files = everyOk({
      entries: [TOUCHED_FILE, AUTHORISED_FILE, RECORDS_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [touchedFile, authorisedFile, recordsFolder] = files.value;
    const authorise = createAuthorise(touchedFile);
    const authorisedDocument = createAuthorisedDocument(authorisedFile);
    const { apply, store } = storeOf();
    const recordsReader = readerHolding({ records: [] });
    const authorised = authoriseOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        recordsReader,
        recordsEditor: createAddingEditor({ added: [authorisedDocument] }),
        source: {
          read: vi.fn<RecordsSource["read"]>().mockReturnValue({
            outcome: "failed",
            error: {
              kind: "records-folder-unreadable",
              folder: recordsFolder,
              detail: "EACCES",
            },
          }),
        },
        store,
      },
      intent: "add",
      request: authorise,
    });

    expect(authorised).toEqual({
      outcome: "failed",
      error: {
        kind: "records-folder",
        failure: { kind: "records-folder-unreadable", folder: recordsFolder, detail: "EACCES" },
      },
    });
    expect(recordsReader.recordsReadingOf).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });
});
