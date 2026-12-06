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
import { createFindingCounts } from "../../domain/records/answering/finding-counts.ts";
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
import {
  authoriseOf,
  pruneDebtOf,
  type RecordDebtRequest,
  recordDebtOf,
} from "./record-commands.ts";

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

const TESTS_ARE_OURS: Principle = { name: "tests-are-ours", title: "Tests are ours" };

const AT_A_BOUNDARY: Principle = {
  name: "external-behaviour-sits-at-a-boundary",
  title: "External behaviour sits at a boundary",
};

const ONE_PLACE_DECIDES: Principle = { name: "one-place-decides", title: "One place decides" };

const PORTS_DECLARED_INSIDE: Rule = {
  name: "ports-declared-inside",
  title: "Ports declared inside",
  principle: AT_A_BOUNDARY,
  standing: "accepted",
};

const WRITTEN_OUT_ANSWERS: Rule = {
  name: "written-out-answers",
  title: "Written-out answers",
  principle: TESTS_ARE_OURS,
  standing: "accepted",
};

const DOER_OR_ORCHESTRATOR: Rule = {
  name: "doer-or-orchestrator",
  title: "Doer or orchestrator",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const DECLARED_NOT_ASSERTED: Rule = {
  name: "declared-not-asserted",
  title: "Declared, not asserted",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const NEEDS_THE_CURRENT_TIME: Case = {
  name: "needs-the-current-time-a-random-value-a-new-id-or-an-outside-ordering",
  title: "Needs the current time, a random value, a new id or an outside ordering",
  standing: "accepted",
  owes: [{ kind: "principle", principle: AT_A_BOUNDARY }],
};

const DOES_ONE_JOB: Case = {
  name: "does-one-job",
  title: "Does one job",
  standing: "accepted",
  owes: [{ kind: "principle", principle: ONE_PLACE_DECIDES }],
};

const GIVES_A_VALUE_ITS_TYPE: Case = {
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

const LANDING_REVISION = "1234567890abcdef1234567890abcdef12345678";

const LOCATION_FILE = "hone-records/authorised-locations/date-used-directly.json";

const CLOCK_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "date-used-directly#clock-sources",
  mechanism: AUDIT,
  anchor: { line: 14, column: 0 },
  snippet: "chargedAt",
} satisfies Omit<CheckFinding, "file">;

const UNCATALOGUED_FINDING = {
  ...CLOCK_FINDING,
  check: "unknown-symptom#nowhere",
} satisfies Omit<CheckFinding, "file">;

const TOUCHED_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "claimed-type#cast-expressions",
  mechanism: ESLINT,
  anchor: { line: 4, column: 9 },
  snippet: "body as Event",
} satisfies Omit<CheckFinding, "file">;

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

const OVER_COUNTED_DEBT = {
  kind: "debt",
  symptom: DATE_USED_DIRECTLY,
  reach: WHOLE_SYMPTOM,
  holding: { held: "stated" },
  findings: 3,
} satisfies Omit<StatedDebt, "file">;

const DEBT_DOCUMENT = {
  document: { version: 2, records: [CLOCK_DEBT_ENTRY] },
} satisfies Omit<RecordsDocument, "file">;

const WEBHOOK_DEBT_DOCUMENT = {
  document: { version: 2, records: [WEBHOOK_DEBT_ENTRY] },
} satisfies Omit<RecordsDocument, "file">;

const createHeldClockDebt = (paths: {
  readonly debtFile: RepoPath;
  readonly orderFile: RepoPath;
}) => {
  const heldClockDebt: PlacedRecord = {
    place: { file: paths.debtFile, index: 0 },
    record: {
      kind: "debt",
      symptom: DATE_USED_DIRECTLY,
      reach: { reaches: "one-check", check: CLOCK_CHECK },
      file: paths.orderFile,
      holding: { held: "stated" },
    },
  };
  return heldClockDebt;
};

const createNotARecordsDocument = (paths: { readonly debtFile: RepoPath }) => {
  const notARecordsDocument: readonly RecordsDocumentRefusal[] = [
    {
      kind: "document-refused",
      file: paths.debtFile,
      issues: [{ path: ["version"], message: "Invalid input: expected 2" }],
    },
  ];
  return notARecordsDocument;
};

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

const editorAdding = (request: {
  readonly added: readonly RecordsDocument[];
  readonly authorisedFile: RepoPath;
}): Pick<
  RecordsEditor,
  | "documentsWithAdded"
  | "documentsWithRepointed"
  | "documentsWithRecounted"
  | "placeOfAddition"
  | "replaceRecord"
> => ({
  documentsWithAdded: vi
    .fn<RecordsEditor["documentsWithAdded"]>()
    .mockReturnValue({ outcome: "ok", value: request.added }),
  documentsWithRepointed: vi
    .fn<RecordsEditor["documentsWithRepointed"]>()
    .mockReturnValue({ outcome: "ok", value: [] }),
  documentsWithRecounted: vi
    .fn<RecordsEditor["documentsWithRecounted"]>()
    .mockReturnValue({ outcome: "ok", value: [] }),
  placeOfAddition: vi
    .fn<RecordsEditor["placeOfAddition"]>()
    .mockReturnValue({ file: request.authorisedFile, index: 0 }),
  replaceRecord: vi
    .fn<RecordsEditor["replaceRecord"]>()
    .mockReturnValue({ outcome: "ok", value: request.added }),
});

const editorRemoving = (request: {
  readonly edit: RecordsEdit;
  readonly recounted: readonly RecordsDocument[];
}): Pick<RecordsEditor, "documentsWithRecounted" | "documentsWithRemoved"> => ({
  documentsWithRecounted: vi
    .fn<RecordsEditor["documentsWithRecounted"]>()
    .mockReturnValue({ outcome: "ok", value: request.recounted }),
  documentsWithRemoved: vi
    .fn<RecordsEditor["documentsWithRemoved"]>()
    .mockReturnValue({ outcome: "ok", value: request.edit }),
});

const NOTHING_CHANGED: TouchedSet = { measured: "yes", paths: new Set() };

const createNewAndWebhookChanged = (paths: {
  readonly touchedFile: RepoPath;
  readonly newFile: RepoPath;
}) => {
  const newAndWebhookChanged: TouchedSet = {
    measured: "yes",
    paths: new Set([paths.touchedFile, paths.newFile]),
  };
  return newAndWebhookChanged;
};

const LEFT_TO_ANOTHER_RUN: TouchedSet = { measured: "elsewhere" };

const UNMEASURED: TouchedSet = {
  measured: "no",
  base: { state: "git-failed", revision: "origin/main", gitMessage: "bad revision" },
};

const RECORD_FILES = [
  ORDER_FILE,
  AUTHORISED_FILE,
  DEBT_FILE,
  LOCATION_FILE,
  TOUCHED_FILE,
  NEW_FILE,
  WEBHOOK_DEBT_FILE,
  RECORDS_FOLDER,
] as const;

const createRecordPaths = (paths: readonly RepoPath[]) => {
  const [
    orderFile,
    authorisedFile,
    debtFile,
    locationFile,
    touchedFile,
    newFile,
    webhookDebtFile,
    recordsFolder,
  ] = paths;
  return {
    orderFile,
    authorisedFile,
    debtFile,
    locationFile,
    touchedFile,
    newFile,
    webhookDebtFile,
    recordsFolder,
  };
};

describe("hone record-debt over a run's unanswered findings", () => {
  const walkerRun: NamedGovernedRun = {
    mechanism: AUDIT,
    nativeExceptions: [],
    coverableKinds: [],
    nestedConfigurations: [],
    unprojectedFolders: [],
  };
  const createRecordDebtRequest = (paths: { readonly orderFile: RepoPath }): RecordDebtRequest => ({
    report: {
      findings: [{ ...CLOCK_FINDING, file: paths.orderFile }],
      answered: [],
      unrecorded: [],
      stale: [],
      debtCounts: [],
      debtFindingCounts: createFindingCounts({
        findings: [{ ...CLOCK_FINDING, file: paths.orderFile }],
      }),
    },
    runs: [walkerRun, { ...walkerRun, mechanism: ESLINT }],
    touched: NOTHING_CHANGED,
    changed: new Set(),
    totals: [],
    moved: [],
    leave: [],
  });

  it("reports a missing engine run without asking the records editor to write debt", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { orderFile, authorisedFile } = createRecordPaths(paths.value);

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const { apply, store } = storeOf();
    const recordsEditor = editorAdding({ authorisedFile, added: [] });
    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run: { ...recordDebtRequest, runs: [] },
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        outcomes: [
          {
            address: "date-used-directly#clock-sources",
            file: orderFile,
            effect: "unrecordable",
            because: { kind: "no-run" },
          },
        ],
        recounted: [],
      },
    });
    expect(recordsEditor.documentsWithAdded).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it("writes one debt record under hone-records/debt for the symptom and check, as the editor adds it", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { orderFile, debtFile, authorisedFile } = createRecordPaths(paths.value);

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const { apply, store } = storeOf();
    const recordsEditor = editorAdding({
      authorisedFile,
      added: [{ ...DEBT_DOCUMENT, file: debtFile }],
    });
    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run: recordDebtRequest,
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
      },
    });
    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith(
      expect.objectContaining({
        documents: [],
        additions: [{ file: debtFile, entry: CLOCK_DEBT_ENTRY }],
      }),
    );
    expect(apply).toHaveBeenCalledWith({
      edit: { write: [{ ...DEBT_DOCUMENT, file: debtFile }], remove: [] },
    });
  });

  it("repoints each record the run found held at a moved path, writing the repointed document, with no finding to record", () => {
    const paths = everyOk({
      entries: ["src/charges/charge-order.ts", DEBT_FILE, ORDER_FILE, AUTHORISED_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [chargeOrderTs, debtFile, orderFile, authorisedFile] = paths.value;
    const heldClockDebt = createHeldClockDebt({ debtFile, orderFile });

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const { apply, store } = storeOf();
    const moved = chargeOrderTs;
    const repointedDocument: RecordsDocument = {
      file: debtFile,
      document: { version: 2, records: [{ ...CLOCK_DEBT_ENTRY, file: moved }] },
    };
    const recordsEditor = {
      ...editorAdding({ authorisedFile, added: [] }),
      documentsWithRepointed: vi
        .fn<RecordsEditor["documentsWithRepointed"]>()
        .mockReturnValue({ outcome: "ok", value: [repointedDocument] }),
    };
    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: readerHolding({ records: [heldClockDebt] }),
        recordsEditor,
        source: sourceOf({ documents: [{ ...DEBT_DOCUMENT, file: debtFile }] }),
        store,
      },
      run: {
        ...recordDebtRequest,
        report: { ...recordDebtRequest.report, findings: [] },
        moved: [{ place: heldClockDebt.place, file: moved }],
      },
    });
    expect({
      recorded,
      repointed: recordsEditor.documentsWithRepointed.mock.calls,
      recounts: vi.mocked(recordsEditor.documentsWithRecounted).mock.calls,
      added: vi.mocked(recordsEditor.documentsWithAdded).mock.calls,
      stored: apply.mock.calls,
    }).toEqual({
      recorded: { outcome: "ok", value: { outcomes: [], recounted: [] } },
      repointed: [
        [
          {
            documents: [{ ...DEBT_DOCUMENT, file: debtFile }],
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
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { debtFile, orderFile, authorisedFile } = createRecordPaths(paths.value);
    const recordDebtRequest = createRecordDebtRequest({ orderFile });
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
    const debtDocument: RecordsDocument = { ...DEBT_DOCUMENT, file: debtFile };
    const recordsEditor = {
      ...editorAdding({ authorisedFile, added: [] }),
      documentsWithRecounted: vi
        .fn<RecordsEditor["documentsWithRecounted"]>()
        .mockReturnValue({ outcome: "ok", value: [debtDocument] }),
    };

    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: readerHolding({ records: [{ place, record: debt }] }),
        recordsEditor,
        source: sourceOf({ documents: [debtDocument] }),
        store,
      },
      run: {
        ...recordDebtRequest,
        report: {
          ...recordDebtRequest.report,
          findings: [],
          stale: [
            {
              kind: "record",
              record: { reason: "over-counted", place, debt, recorded: 3, answered: 1 },
            },
          ],
        },
      },
    });

    expect({
      recorded,
      recounts: recordsEditor.documentsWithRecounted.mock.calls,
      added: vi.mocked(recordsEditor.documentsWithAdded).mock.calls,
      stored: apply.mock.calls,
    }).toEqual({
      recorded: {
        outcome: "ok",
        value: { outcomes: [], recounted: [{ place, debt, findings: 1 }] },
      },
      added: [[{ documents: [debtDocument], additions: [] }]],
      recounts: [[{ documents: [debtDocument], recounts: [{ place, findings: 1 }] }]],
      stored: [[{ edit: { write: [debtDocument], remove: [] } }]],
    });
  });

  it("counts new debt by the run's count of findings debt answers on its check and file, which can exceed its unanswered findings", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { orderFile, debtFile, authorisedFile } = createRecordPaths(paths.value);

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const { store } = storeOf();
    const recordsEditor = editorAdding({
      authorisedFile,
      added: [{ ...DEBT_DOCUMENT, file: debtFile }],
    });
    const secondClock: CheckFinding = {
      ...CLOCK_FINDING,
      file: orderFile,
      anchor: { line: 30, column: 2 },
    };

    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run: {
        ...recordDebtRequest,
        report: {
          ...recordDebtRequest.report,
          debtFindingCounts: createFindingCounts({
            findings: [{ ...CLOCK_FINDING, file: orderFile }, secondClock],
          }),
        },
      },
    });

    expect({ recorded, added: vi.mocked(recordsEditor.documentsWithAdded).mock.calls }).toEqual({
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
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { locationFile, orderFile, debtFile, authorisedFile } = createRecordPaths(paths.value);
    const recordDebtRequest = createRecordDebtRequest({ orderFile });
    const { store } = storeOf();
    const recordsEditor = editorAdding({
      authorisedFile,
      added: [{ ...DEBT_DOCUMENT, file: debtFile }],
    });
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

    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run: {
        ...recordDebtRequest,
        report: {
          ...recordDebtRequest.report,
          findings: [],
          answered: [{ finding: { ...CLOCK_FINDING, file: orderFile }, by: [carriedLocation] }],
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
      },
    });
  });

  it("writes the findings' count, not the inline disable's, when a finding and an inline disable share a check and file", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { orderFile, debtFile, authorisedFile } = createRecordPaths(paths.value);

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const { store } = storeOf();
    const recordsEditor = editorAdding({
      authorisedFile,
      added: [{ ...DEBT_DOCUMENT, file: debtFile }],
    });
    const disable: AttributedCheckException = {
      ruleSet: TOOL_RULE_SET,
      kind: "inline-disable",
      mechanism: AUDIT,
      check: "date-used-directly#clock-sources",
      file: orderFile,
      line: 20,
      text: "// hone-disable-next-line date-used-directly#clock-sources",
      reach: "one-check",
    };

    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run: {
        ...recordDebtRequest,
        report: { ...recordDebtRequest.report, unrecorded: [disable] },
        runs: [{ ...walkerRun, coverableKinds: ["inline-disable"] }],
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
      },
    });
  });

  it("fails with the records-folder failure when the symptom's name cannot name a records file", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { orderFile, authorisedFile } = createRecordPaths(paths.value);

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const unnameable: Symptom = { ...DATE_USED_DIRECTLY, name: "Not A Name" };
    const recordsEditor = editorAdding({ authorisedFile, added: [] });
    const recorded = recordDebtOf({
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
        ...recordDebtRequest,
        report: {
          ...recordDebtRequest.report,
          findings: [{ ...CLOCK_FINDING, file: orderFile, check: "Not A Name#clock-sources" }],
          debtFindingCounts: createFindingCounts({
            findings: [{ ...CLOCK_FINDING, file: orderFile, check: "Not A Name#clock-sources" }],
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
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { orderFile, authorisedFile } = createRecordPaths(paths.value);

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const acme = { name: ruleSetNameOf("acme") };
    const teamSymptom: Symptom = { ...DATE_USED_DIRECTLY, ruleSet: acme };
    const recordsEditor = editorAdding({ authorisedFile, added: [] });
    const recorded = recordDebtOf({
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
        ...recordDebtRequest,
        report: {
          ...recordDebtRequest.report,
          findings: [{ ...CLOCK_FINDING, file: orderFile, ruleSet: acme }],
          debtFindingCounts: createFindingCounts({
            findings: [{ ...CLOCK_FINDING, file: orderFile }],
          }),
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
            file: orderFile,
            effect: "recorded",
            findings: 1,
          },
        ],
        recounted: [],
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
    const paths = everyOk({
      entries: ["src/orders", "src", ORDER_FILE, AUTHORISED_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orders, src, orderFile, authorisedFile] = paths.value;

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const { apply, store } = storeOf();
    const folder = orders;
    const unprojected = { folder, selectionFolder: src };
    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: editorAdding({ authorisedFile, added: [] }),
        source: sourceOf({ documents: [] }),
        store,
      },
      run: {
        ...recordDebtRequest,
        runs: [
          {
            mechanism: CLOCK_FINDING.mechanism,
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
            address: CLOCK_FINDING.check,
            file: orderFile,
            effect: "nested-configuration",
            mechanism: CLOCK_FINDING.mechanism,
            ...unprojected,
          },
        ],
        recounted: [],
      },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("reads the held records from the source's documents, against the catalogue and no base", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { debtFile, orderFile, authorisedFile } = createRecordPaths(paths.value);

    const heldClockDebt = createHeldClockDebt({ debtFile, orderFile });

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const { store } = storeOf();
    const recordsReader = readerHolding({ records: [heldClockDebt] });
    recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader,
        recordsEditor: editorAdding({ authorisedFile, added: [] }),
        source: sourceOf({ documents: [{ ...DEBT_DOCUMENT, file: debtFile }] }),
        store,
      },
      run: recordDebtRequest,
    });
    expect(recordsReader.recordsReadingOf).toHaveBeenCalledWith({
      documents: [{ ...DEBT_DOCUMENT, file: debtFile }],
      catalogue: REPORT_CATALOGUE,
      base: { measured: "no", base: { state: "not-given" } },
    });
  });

  it("writes nothing the second time, when the first run's records are held", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { orderFile, debtFile, authorisedFile } = createRecordPaths(paths.value);

    const heldClockDebt = createHeldClockDebt({ debtFile, orderFile });

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const { apply, store } = storeOf();
    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: readerHolding({ records: [heldClockDebt] }),
        recordsEditor: editorAdding({ authorisedFile, added: [] }),
        source: sourceOf({ documents: [{ ...DEBT_DOCUMENT, file: debtFile }] }),
        store,
      },
      run: recordDebtRequest,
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
      },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("declines debt on a file the change created or changed when this run assesses forfeiture, as the check forfeits the same debt", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { touchedFile, newFile, orderFile, authorisedFile } = createRecordPaths(paths.value);
    const newAndWebhookChanged = createNewAndWebhookChanged({ touchedFile, newFile });

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const { apply, store } = storeOf();
    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: editorAdding({ authorisedFile, added: [] }),
        source: sourceOf({ documents: [] }),
        store,
      },
      run: {
        ...recordDebtRequest,
        report: {
          ...recordDebtRequest.report,
          findings: [
            { ...CLOCK_FINDING, file: newFile },
            { ...TOUCHED_FINDING, file: touchedFile },
          ],
          debtFindingCounts: createFindingCounts({
            findings: [
              { ...CLOCK_FINDING, file: newFile },
              { ...TOUCHED_FINDING, file: touchedFile },
            ],
          }),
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
      },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("writes a changed file's debt under no-new-findings only while its check's total across the changed files stays at landing", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { touchedFile, newFile, webhookDebtFile, orderFile, authorisedFile } = createRecordPaths(
      paths.value,
    );
    const recordDebtRequest = createRecordDebtRequest({ orderFile });
    const newFileFinding = { ...CLOCK_FINDING, file: newFile };
    const touchedFinding = { ...TOUCHED_FINDING, file: touchedFile };
    const { apply, store } = storeOf();
    const webhookDebtDocument = { ...WEBHOOK_DEBT_DOCUMENT, file: webhookDebtFile };
    const recordsEditor = editorAdding({ authorisedFile, added: [webhookDebtDocument] });
    const changed = new Set([touchedFile, newFile]);
    const run: RecordDebtRequest = {
      ...recordDebtRequest,
      report: {
        ...recordDebtRequest.report,
        findings: [newFileFinding, touchedFinding],
        debtFindingCounts: createFindingCounts({ findings: [newFileFinding, touchedFinding] }),
      },
      touched: { measured: "pinned-ancestor", paths: changed, landingRevision: LANDING_REVISION },
      changed,
      totals: [
        { check: TOUCHED_FINDING.check, landing: 1, observed: 1, files: [touchedFile] },
        { check: CLOCK_FINDING.check, landing: 0, observed: 1, files: [newFile] },
      ],
    };

    const recorded = recordDebtOf({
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
        recounted: [],
      },
    });
  });

  it("writes the debt document of a changed file whose check's total across the changed files stays at landing", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { touchedFile, newFile, webhookDebtFile, orderFile, authorisedFile } = createRecordPaths(
      paths.value,
    );
    const recordDebtRequest = createRecordDebtRequest({ orderFile });
    const newFileFinding = { ...CLOCK_FINDING, file: newFile };
    const touchedFinding = { ...TOUCHED_FINDING, file: touchedFile };
    const { apply, store } = storeOf();
    const webhookDebtDocument = { ...WEBHOOK_DEBT_DOCUMENT, file: webhookDebtFile };
    const recordsEditor = editorAdding({ authorisedFile, added: [webhookDebtDocument] });
    const pinned: TouchedSet = {
      measured: "pinned-ancestor",
      paths: new Set([touchedFile, newFile]),
      landingRevision: LANDING_REVISION,
    };
    const run: RecordDebtRequest = {
      ...recordDebtRequest,
      report: {
        ...recordDebtRequest.report,
        findings: [newFileFinding, touchedFinding],
        debtFindingCounts: createFindingCounts({ findings: [newFileFinding, touchedFinding] }),
      },
      touched: pinned,
      changed: new Set([touchedFile, newFile]),
      totals: [
        { check: TOUCHED_FINDING.check, landing: 1, observed: 1, files: [touchedFile] },
        { check: CLOCK_FINDING.check, landing: 0, observed: 1, files: [newFile] },
      ],
    };

    recordDebtOf({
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

    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith(
      expect.objectContaining({
        additions: [{ file: webhookDebtFile, entry: WEBHOOK_DEBT_ENTRY }],
      }),
    );
    expect(apply).toHaveBeenCalledWith({ edit: { write: [webhookDebtDocument], remove: [] } });
  });

  it("writes debt on a file the change changed when another run assesses forfeiture, as the check answers the finding by it", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { touchedFile, webhookDebtFile, orderFile, authorisedFile } = createRecordPaths(
      paths.value,
    );

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const { apply, store } = storeOf();
    const recordsEditor = editorAdding({
      authorisedFile,
      added: [{ ...WEBHOOK_DEBT_DOCUMENT, file: webhookDebtFile }],
    });
    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run: {
        ...recordDebtRequest,
        report: {
          ...recordDebtRequest.report,
          findings: [{ ...TOUCHED_FINDING, file: touchedFile }],
          debtFindingCounts: createFindingCounts({
            findings: [{ ...TOUCHED_FINDING, file: touchedFile }],
          }),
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
      },
    });
    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith(
      expect.objectContaining({
        documents: [],
        additions: [{ file: webhookDebtFile, entry: WEBHOOK_DEBT_ENTRY }],
      }),
    );
    expect(apply).toHaveBeenCalledWith({
      edit: { write: [{ ...WEBHOOK_DEBT_DOCUMENT, file: webhookDebtFile }], remove: [] },
    });
  });

  it("gives a line to a finding it cannot record debt for, and records the others", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { orderFile, debtFile, authorisedFile } = createRecordPaths(paths.value);

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const { apply, store } = storeOf();
    const recordsEditor = editorAdding({
      authorisedFile,
      added: [{ ...DEBT_DOCUMENT, file: debtFile }],
    });
    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run: {
        ...recordDebtRequest,
        report: {
          ...recordDebtRequest.report,
          findings: [
            { ...UNCATALOGUED_FINDING, file: orderFile },
            { ...CLOCK_FINDING, file: orderFile },
          ],
          debtFindingCounts: createFindingCounts({
            findings: [
              { ...UNCATALOGUED_FINDING, file: orderFile },
              { ...CLOCK_FINDING, file: orderFile },
            ],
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
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { orderFile, authorisedFile } = createRecordPaths(paths.value);

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const { apply, store } = storeOf();
    const recordsEditor = editorAdding({ authorisedFile, added: [] });
    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run: {
        ...recordDebtRequest,
        report: {
          ...recordDebtRequest.report,
          findings: [{ ...UNCATALOGUED_FINDING, file: orderFile }],
          debtFindingCounts: createFindingCounts({
            findings: [{ ...UNCATALOGUED_FINDING, file: orderFile }],
          }),
        },
      },
    });

    expect(recorded).toEqual({
      outcome: "ok",
      value: {
        outcomes: [
          {
            address: "unknown-symptom#nowhere",
            file: orderFile,
            effect: "unrecordable",
            because: { kind: "no-check" },
          },
        ],
        recounted: [],
      },
    });
    expect(recordsEditor.documentsWithAdded).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it("writes nothing, reads nothing and prints nothing when the run left nothing unanswered", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { orderFile, authorisedFile } = createRecordPaths(paths.value);

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const { apply, store } = storeOf();
    const source = sourceOf({ documents: [] });
    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: editorAdding({ authorisedFile, added: [] }),
        source,
        store,
      },
      run: { ...recordDebtRequest, report: { ...recordDebtRequest.report, findings: [] } },
    });

    expect(recorded).toEqual({ outcome: "ok", value: { outcomes: [], recounted: [] } });
    expect(source.read).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it("lowers an over-counted record without a base when nothing else is to be recorded, since lowering needs no touched set", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { debtFile, orderFile, authorisedFile } = createRecordPaths(paths.value);
    const recordDebtRequest = createRecordDebtRequest({ orderFile });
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
    const recountedDocument: RecordsDocument = { ...DEBT_DOCUMENT, file: debtFile };
    const recordsEditor = {
      ...editorAdding({ authorisedFile, added: [] }),
      documentsWithRecounted: vi
        .fn<RecordsEditor["documentsWithRecounted"]>()
        .mockReturnValue({ outcome: "ok", value: [recountedDocument] }),
    };

    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor,
        source: sourceOf({ documents: [{ ...DEBT_DOCUMENT, file: debtFile }] }),
        store,
      },
      run: {
        ...recordDebtRequest,
        report: {
          ...recordDebtRequest.report,
          findings: [],
          stale: [
            {
              kind: "record",
              record: { reason: "over-counted", ...counted, recorded: 2, answered: 1 },
            },
          ],
          debtCounts: [{ ...counted, answered: 1 }],
        },
        touched: UNMEASURED,
      },
    });

    expect({ recorded, stored: apply.mock.calls }).toEqual({
      recorded: {
        outcome: "ok",
        value: { outcomes: [], recounted: [{ ...counted, findings: 1 }] },
      },
      stored: [[{ edit: { write: [recountedDocument], remove: [] } }]],
    });
  });

  it("fails with git's own words when the run could not measure the change", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { orderFile, authorisedFile } = createRecordPaths(paths.value);

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const { apply, store } = storeOf();
    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: editorAdding({ authorisedFile, added: [] }),
        source: sourceOf({ documents: [] }),
        store,
      },
      run: { ...recordDebtRequest, touched: UNMEASURED },
    });

    expect(recorded).toEqual({
      outcome: "failed",
      error: { kind: "git-failed", detail: "bad revision" },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("fails, without writing, when hone-records holds a file it cannot read as records", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { debtFile, orderFile, authorisedFile } = createRecordPaths(paths.value);

    const notARecordsDocument = createNotARecordsDocument({ debtFile });

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const { apply, store } = storeOf();
    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: {
          recordsReadingOf: vi
            .fn<RecordsReader["recordsReadingOf"]>()
            .mockReturnValue({ outcome: "failed", error: notARecordsDocument }),
        },
        recordsEditor: editorAdding({ authorisedFile, added: [] }),
        source: sourceOf({ documents: [{ file: debtFile, document: { records: [] } }] }),
        store,
      },
      run: recordDebtRequest,
    });
    expect(recorded).toEqual({
      outcome: "failed",
      error: { kind: "records-documents", refusals: notARecordsDocument },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("passes on the failure of the store that could not write", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { debtFile, orderFile, authorisedFile } = createRecordPaths(paths.value);

    const recordDebtRequest = createRecordDebtRequest({ orderFile });

    const { apply, store } = storeOf();
    apply.mockReturnValue({
      outcome: "failed",
      error: {
        kind: "file-unwritable",
        path: "/work/shop/hone-records/debt/date-used-directly.json",
        detail: "EACCES",
      },
    });
    const recorded = recordDebtOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: editorAdding({
          authorisedFile,
          added: [{ ...DEBT_DOCUMENT, file: debtFile }],
        }),
        source: sourceOf({ documents: [] }),
        store,
      },
      run: recordDebtRequest,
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

const createPaidDebt = (paths: { readonly debtFile: RepoPath; readonly orderFile: RepoPath }) => {
  const paidDebt: PlacedRecord = {
    place: { file: paths.debtFile, index: 0 },
    record: {
      kind: "debt",
      symptom: DATE_USED_DIRECTLY,
      reach: WHOLE_SYMPTOM,
      file: paths.orderFile,
      holding: { held: "stated" },
    },
  };
  return paidDebt;
};

const createStaleLocation = (paths: {
  readonly locationFile: RepoPath;
  readonly newFile: RepoPath;
}) => {
  const staleLocation: PlacedRecord = {
    place: { file: paths.locationFile, index: 0 },
    record: {
      kind: "authorised-location",
      symptom: DATE_USED_DIRECTLY,
      reach: { reaches: "one-check", check: CLOCK_CHECK },
      file: paths.newFile,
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
  };
  return staleLocation;
};

describe("hone prune-debt over a run's paid, stale and forfeited debt", () => {
  it("removes exactly the debt the report listed, from the document that holds it", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { debtFile, orderFile } = createRecordPaths(paths.value);

    const paidDebt = createPaidDebt({ debtFile, orderFile });

    const { apply, store } = storeOf();
    const recordsEditor = editorRemoving({
      edit: { write: [], remove: [debtFile] },
      recounted: [],
    });
    const pruned = pruneDebtOf({
      ports: {
        recordsEditor,
        source: sourceOf({ documents: [{ ...DEBT_DOCUMENT, file: debtFile }] }),
        store,
      },
      report: {
        paid: [{ debt: paidDebt, answeredBy: [] }],
        stale: [],
        forfeited: [],
        debtCounts: [],
      },
      touched: NOTHING_CHANGED,
    });
    expect(pruned).toMatchObject({
      outcome: "ok",
      value: {
        debts: {
          removed: [{ place: { file: debtFile, index: 0 }, reason: "paid" }],
          recounted: [],
        },
        records: [],
      },
    });
    expect(recordsEditor.documentsWithRemoved).toHaveBeenCalledWith({
      documents: [{ ...DEBT_DOCUMENT, file: debtFile }],
      places: [{ file: debtFile, index: 0 }],
    });
    expect(apply).toHaveBeenCalledWith({ edit: { write: [], remove: [debtFile] } });
  });

  it("removes a stale authorised location in the same edit as the debt, giving it back beside the debt", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { debtFile, locationFile, orderFile, newFile } = createRecordPaths(paths.value);

    const staleLocation = createStaleLocation({ locationFile, newFile });

    const paidDebt = createPaidDebt({ debtFile, orderFile });

    const { apply, store } = storeOf();
    const recordsEditor = editorRemoving({
      edit: { write: [], remove: [debtFile, locationFile] },
      recounted: [],
    });

    const pruned = pruneDebtOf({
      ports: {
        recordsEditor,
        source: sourceOf({ documents: [{ ...DEBT_DOCUMENT, file: debtFile }] }),
        store,
      },
      report: {
        paid: [{ debt: paidDebt, answeredBy: [] }],
        stale: [{ kind: "record", record: { placed: staleLocation, reason: "file-gone" } }],
        forfeited: [],
        debtCounts: [],
      },
      touched: NOTHING_CHANGED,
    });

    expect({
      pruned,
      removedFrom: vi.mocked(recordsEditor.documentsWithRemoved).mock.calls,
      applied: apply.mock.calls,
    }).toEqual({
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
      removedFrom: [
        [
          {
            documents: [{ ...DEBT_DOCUMENT, file: debtFile }],
            places: [paidDebt.place, staleLocation.place],
          },
        ],
      ],
      applied: [[{ edit: { write: [], remove: [debtFile, locationFile] } }]],
    });
  });

  it("writes nothing when the report lists nothing to remove", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const { apply, store } = storeOf();
    const recordsEditor = editorRemoving({ edit: { write: [], remove: [] }, recounted: [] });
    const pruned = pruneDebtOf({
      ports: {
        recordsEditor,
        source: sourceOf({ documents: [{ ...DEBT_DOCUMENT, file: debtFile.value }] }),
        store,
      },
      report: { paid: [], stale: [], forfeited: [], debtCounts: [] },
      touched: NOTHING_CHANGED,
    });

    expect(pruned).toEqual({
      outcome: "ok",
      value: { debts: { removed: [], recounted: [] }, records: [] },
    });
    expect(recordsEditor.documentsWithRemoved).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it("lowers the count of debt the run reports as over-counted, writing the recounted document", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { debtFile, orderFile, touchedFile, newFile } = createRecordPaths(paths.value);
    const newAndWebhookChanged = createNewAndWebhookChanged({ touchedFile, newFile });
    const { apply, store } = storeOf();
    const counted: { readonly place: RecordPlace; readonly debt: StatedDebt } = {
      place: { file: debtFile, index: 0 },
      debt: { ...OVER_COUNTED_DEBT, file: orderFile },
    };
    const recountedDocument: RecordsDocument = {
      file: debtFile,
      document: { version: 2, records: [{ ...CLOCK_DEBT_ENTRY, findings: 1 }] },
    };
    const recordsEditor = editorRemoving({
      edit: { write: [], remove: [] },
      recounted: [recountedDocument],
    });

    const pruned = pruneDebtOf({
      ports: {
        recordsEditor,
        source: sourceOf({ documents: [{ ...DEBT_DOCUMENT, file: debtFile }] }),
        store,
      },
      report: {
        paid: [],
        forfeited: [],
        stale: [
          {
            kind: "record",
            record: { reason: "over-counted", ...counted, recorded: 3, answered: 1 },
          },
        ],
        debtCounts: [{ ...counted, answered: 1 }],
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
    expect(recordsEditor.documentsWithRecounted).toHaveBeenCalledWith({
      documents: [{ ...DEBT_DOCUMENT, file: debtFile }],
      recounts: [{ place: counted.place, findings: 1 }],
    });
    expect(apply).toHaveBeenCalledWith({ edit: { write: [recountedDocument], remove: [] } });
  });

  it("recounts before removing, handing the removal the recounted documents, and applies the edit once", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { debtFile, orderFile } = createRecordPaths(paths.value);
    const paidDebt = createPaidDebt({ debtFile, orderFile });
    const { apply, store } = storeOf();
    const counted: { readonly place: RecordPlace; readonly debt: StatedDebt } = {
      place: { file: debtFile, index: 1 },
      debt: { ...OVER_COUNTED_DEBT, file: orderFile },
    };
    const recountedDocument: RecordsDocument = {
      file: debtFile,
      document: { version: 2, records: [CLOCK_DEBT_ENTRY, { ...CLOCK_DEBT_ENTRY, findings: 1 }] },
    };
    const removedDocument: RecordsDocument = {
      file: debtFile,
      document: { version: 2, records: [{ ...CLOCK_DEBT_ENTRY, findings: 1 }] },
    };
    const recordsEditor = editorRemoving({
      edit: { write: [removedDocument], remove: [] },
      recounted: [recountedDocument],
    });

    const pruned = pruneDebtOf({
      ports: {
        recordsEditor,
        source: sourceOf({ documents: [{ ...DEBT_DOCUMENT, file: debtFile }] }),
        store,
      },
      report: {
        paid: [{ debt: paidDebt, answeredBy: [] }],
        forfeited: [],
        stale: [
          {
            kind: "record",
            record: { reason: "over-counted", ...counted, recorded: 3, answered: 1 },
          },
        ],
        debtCounts: [{ ...counted, answered: 1 }],
      },
      touched: NOTHING_CHANGED,
    });

    expect({
      pruned,
      removedFrom: vi.mocked(recordsEditor.documentsWithRemoved).mock.calls,
      applied: apply.mock.calls,
    }).toEqual({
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
      removedFrom: [[{ documents: [recountedDocument], places: [paidDebt.place] }]],
      applied: [[{ edit: { write: [removedDocument], remove: [] } }]],
    });
  });
});

const AUTHORISE = {
  answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  case: "gives-a-value-its-type",
  owes: "declared-not-asserted",
  whys: CAUSAL_WHY_CHAIN.whys,
  rootCause: CAUSAL_WHY_CHAIN.rootCause,
  rootEvidence: CAUSAL_WHY_CHAIN.rootEvidence,
  readback: CAUSAL_WHY_CHAIN.readback,
  owner: CAUSAL_WHY_CHAIN.owner,
} satisfies Omit<AuthoriseRequest, "file">;

const createAuthorisation = (paths: {
  readonly authorisedFile: RepoPath;
  readonly touchedFile: RepoPath;
}) => {
  const heldPlace = { file: paths.authorisedFile, index: 1 };
  const heldLocation: PlacedRecord = {
    place: heldPlace,
    record: {
      kind: "authorised-location",
      symptom: CLAIMED_TYPE,
      reach: { reaches: "one-check", check: CAST_CHECK },
      file: paths.touchedFile,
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
  };
  const givenLocation: PlacedRecord = {
    place: heldPlace,
    record: {
      kind: "authorised-location",
      symptom: CLAIMED_TYPE,
      reach: { reaches: "one-check", check: CAST_CHECK },
      file: paths.touchedFile,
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
  };
  const authorise: AuthoriseRequest = { ...AUTHORISE, file: paths.touchedFile };
  const authorisedDocument: RecordsDocument = {
    file: paths.authorisedFile,
    document: {
      version: 2,
      records: [
        {
          answers: "claimed-type",
          file: paths.touchedFile,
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
  };
  return { heldPlace, heldLocation, givenLocation, authorise, authorisedDocument };
};

describe("hone authorise over the person's arguments", () => {
  it("writes the one record when the reading accepts it", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { authorisedFile, touchedFile } = createRecordPaths(paths.value);

    const authorisation = createAuthorisation({ authorisedFile, touchedFile });

    const { apply, store } = storeOf();
    const authorised = authoriseOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: editorAdding({
          authorisedFile,
          added: [authorisation.authorisedDocument],
        }),
        source: sourceOf({ documents: [] }),
        store,
      },
      intent: "add",
      request: authorisation.authorise,
    });

    expect(authorised).toEqual({
      outcome: "ok",
      value: {
        intent: "add",
        authorising: {
          judged: "accepted",
          edit: { write: [authorisation.authorisedDocument], remove: [] },
        },
      },
    });
    expect(apply).toHaveBeenCalledWith({
      edit: { write: [authorisation.authorisedDocument], remove: [] },
    });
  });

  it("writes nothing when the reading refuses the chain", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { authorisedFile, touchedFile } = createRecordPaths(paths.value);

    const authorisation = createAuthorisation({ authorisedFile, touchedFile });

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
        recordsEditor: editorAdding({
          authorisedFile,
          added: [authorisation.authorisedDocument],
        }),
        source: sourceOf({ documents: [] }),
        store,
      },
      intent: "add",
      request: { ...authorisation.authorise, rootCause: "no" },
    });

    expect(authorised).toMatchObject({
      outcome: "ok",
      value: { intent: "add", authorising: { judged: "refused" } },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("writes nothing for a record already held", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { authorisedFile, touchedFile } = createRecordPaths(paths.value);

    const authorisation = createAuthorisation({ authorisedFile, touchedFile });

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
        recordsEditor: editorAdding({
          authorisedFile,
          added: [authorisation.authorisedDocument],
        }),
        source: sourceOf({ documents: [authorisation.authorisedDocument] }),
        store,
      },
      intent: "add",
      request: authorisation.authorise,
    });

    expect(authorised).toEqual({
      outcome: "ok",
      value: {
        intent: "add",
        authorising: { judged: "already-held", heldIn: authorisedFile },
      },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("with the intent to repoint, writes the held location with only its evidence replaced", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { authorisedFile, touchedFile } = createRecordPaths(paths.value);
    const authorisation = createAuthorisation({ authorisedFile, touchedFile });
    const { apply, store } = storeOf();
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            records: [authorisation.heldLocation],
            refused: [
              {
                place: { file: authorisedFile, index: 0 },
                refusals: [{ kind: "duplicate", of: authorisation.heldPlace }],
              },
            ],
            notes: [],
            base: { measured: "no", base: { state: "not-given" } },
          },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            records: [authorisation.givenLocation],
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
        recordsEditor: editorAdding({
          authorisedFile,
          added: [authorisation.authorisedDocument],
        }),
        source: sourceOf({ documents: [authorisation.authorisedDocument] }),
        store,
      },
      intent: "repoint",
      request: authorisation.authorise,
    });

    expect(authorised).toEqual({
      outcome: "ok",
      value: {
        intent: "repoint",
        repointing: {
          judged: "repointed",
          edit: { write: [authorisation.authorisedDocument], remove: [] },
          place: authorisation.heldPlace,
        },
      },
    });
    expect(apply).toHaveBeenCalledWith({
      edit: { write: [authorisation.authorisedDocument], remove: [] },
    });
  });

  it("with the intent to repoint, writes nothing when no location with that identity is held", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { authorisedFile, touchedFile } = createRecordPaths(paths.value);

    const authorisation = createAuthorisation({ authorisedFile, touchedFile });

    const { apply, store } = storeOf();

    const authorised = authoriseOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: editorAdding({
          authorisedFile,
          added: [authorisation.authorisedDocument],
        }),
        source: sourceOf({ documents: [] }),
        store,
      },
      intent: "repoint",
      request: authorisation.authorise,
    });

    expect(authorised).toEqual({
      outcome: "ok",
      value: { intent: "repoint", repointing: { judged: "not-held" } },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("fails, without reading, when the records folder cannot be read", () => {
    const paths = everyOk({ entries: RECORD_FILES, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const { recordsFolder, authorisedFile, touchedFile } = createRecordPaths(paths.value);

    const authorisation = createAuthorisation({ authorisedFile, touchedFile });

    const { apply, store } = storeOf();
    const recordsReader = readerHolding({ records: [] });
    const authorised = authoriseOf({
      ports: {
        catalogue: REPORT_CATALOGUE,
        recordsReader,
        recordsEditor: editorAdding({
          authorisedFile,
          added: [authorisation.authorisedDocument],
        }),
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
      request: authorisation.authorise,
    });

    expect(authorised).toEqual({
      outcome: "failed",
      error: {
        kind: "records-folder",
        failure: {
          kind: "records-folder-unreadable",
          folder: recordsFolder,
          detail: "EACCES",
        },
      },
    });
    expect(recordsReader.recordsReadingOf).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });
});
