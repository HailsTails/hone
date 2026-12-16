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
import type { DebtCount, OverCountedDebt } from "../../domain/records/answering/debt-counts.ts";
import { createFindingCounts } from "../../domain/records/answering/finding-counts.ts";
import type { RecordedDebtEffects } from "../../domain/records/debt/recorded-debt-effects.ts";
import type {
  PlacedRecord,
  RecordPlace,
  RecordsDocument,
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
import type { ClauseAddress } from "../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../domain/rule-set/create-clause-address.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { AuthoriseRequest } from "../ports/authorising.ts";
import type { RecordsEditor } from "../ports/records/records-editor.ts";
import type { RecordsReader } from "../ports/records/records-reader.ts";
import type { RecordsSource } from "../ports/records/records-source.ts";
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
} satisfies Omit<Check, "clause">;

const CAST_CHECK = {
  name: "cast-expressions",
  symptom: CLAIMED_TYPE,
  page: "claimed-type/cast-expressions.md",
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const ORDER_FILE = "src/orders/charge-order.ts";

const NEW_FILE = "src/orders/refund-order.ts";

const TOUCHED_FILE = "src/adapters/stripe-webhook.ts";

const DEBT_FILE = "hone-records/debt/date-used-directly.json";

const WEBHOOK_DEBT_FILE = "hone-records/debt/claimed-type.json";

const AUTHORISED_FILE = "hone-records/authorised-locations/claimed-type.json";

const LOCATION_FILE = "hone-records/authorised-locations/date-used-directly.json";

const RECORDS_FOLDER = "hone-records";

const ORDER_RECORDING_PATHS = [ORDER_FILE, RECORDS_FOLDER] as const;

const AUTHORISING_PATHS = [TOUCHED_FILE, AUTHORISED_FILE, RECORDS_FOLDER] as const;

const DEBT_PATHS = [ORDER_FILE, DEBT_FILE, RECORDS_FOLDER] as const;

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

const createTouchedFinding = (request: { readonly touchedFile: RepoPath }): CheckFinding => ({
  ruleSet: TOOL_RULE_SET,
  check: "claimed-type#cast-expressions",
  mechanism: ESLINT,
  file: request.touchedFile,
  anchor: { line: 4, column: 9 },
  snippet: "body as Event",
});

const OK = { outcome: "ok", value: undefined } as const;

const createClockEntry = (request: { readonly orderFile: RepoPath }) => ({
  answers: "date-used-directly#clock-sources",
  file: request.orderFile,
  findings: 1,
});

const createWebhookDebtEntry = (request: { readonly touchedFile: RepoPath }) => ({
  answers: "claimed-type#cast-expressions",
  file: request.touchedFile,
  findings: 1,
});

const createDebtDocument = (request: {
  readonly debtFile: RepoPath;
  readonly entry: { readonly answers: string; readonly file: RepoPath; readonly findings: number };
}): RecordsDocument => ({
  file: request.debtFile,
  document: { version: 2, records: [request.entry] },
});

const REPORT_ADDRESSES = ["CD-17#clock-sources", "CD-2#cast-expressions"] as const;

const createReportFixtures = (request: {
  readonly clockSources: ClauseAddress;
  readonly castExpressions: ClauseAddress;
}) => {
  const { clockSources, castExpressions } = request;
  const clockCheck: Check = { ...CLOCK_CHECK, clause: clockSources };
  const castCheck: Check = { ...CAST_CHECK, clause: castExpressions };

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
    clauses: [
      { clause: clockSources, sight: { kind: "one-symptom", symptom: DATE_USED_DIRECTLY } },
      { clause: castExpressions, sight: { kind: "one-symptom", symptom: CLAIMED_TYPE } },
    ],
    checks: [clockCheck, castCheck],
    namedBans: [],
  };

  return { clockCheck, castCheck, reportCatalogue };
};

const createHeldClockDebt = (request: {
  readonly clockCheck: Check;
  readonly debtFile: RepoPath;
  readonly orderFile: RepoPath;
}): { readonly place: RecordPlace; readonly record: StatedDebt } => ({
  place: { file: request.debtFile, index: 0 },
  record: {
    kind: "debt",
    symptom: DATE_USED_DIRECTLY,
    reach: { reaches: "one-check", check: request.clockCheck },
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
  entry: {
    answers: "date-used-directly#clock-sources",
    file: request.orderFile,
    findings: 1,
    note: "inherited",
  },
});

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
  replaceRecord: vi
    .fn<RecordsEditor["replaceRecord"]>()
    .mockReturnValue({ outcome: "ok", value: request.added }),
});

const createAuthorisingEditor = (request: {
  readonly added: readonly RecordsDocument[];
  readonly additionPlace: RecordPlace;
}) => ({
  ...createAddingEditor({ added: request.added }),
  placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>().mockReturnValue(request.additionPlace),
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

const OVER_COUNTED = { reason: "over-counted" } satisfies Pick<OverCountedDebt, "reason">;

describe("hone record-debt over a run's unanswered findings", () => {
  const walkerRun: NamedGovernedRun = {
    mechanism: AUDIT,
    nativeExceptions: [],
    coverableKinds: [],
    nestedConfigurations: [],
    unprojectedFolders: [],
  };
  const createRequest = (input: {
    readonly clockFinding: CheckFinding;
  }): Omit<RecordDebtRequest, "engines"> => ({
    report: {
      findings: [input.clockFinding],
      answered: [],
      unrecorded: [],
      stale: [],
      refused: [],
      debtCounts: [],
      debtFindingCounts: createFindingCounts({ findings: [input.clockFinding] }),
    },
    runs: [walkerRun, { ...walkerRun, mechanism: ESLINT }],
    records: [],
    touched: NOTHING_CHANGED,
    totals: [],
    baselined: [],
    moved: [],
    leave: [],
  });

  const createRepointingDebt = (input: {
    readonly clockCheck: Check;
    readonly reportCatalogue: SymptomCatalogue;
    readonly orderFile: RepoPath;
    readonly debtFile: RepoPath;
    readonly recordsFolder: RepoPath;
    readonly moved: RepoPath;
  }) => {
    const { clockCheck, orderFile, debtFile, moved } = input;
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
    const heldClockDebt = createHeldClockDebt({ clockCheck, debtFile, orderFile });
    const request = createRequest({ clockFinding: createClockFinding({ orderFile }) });
    const { apply, store } = storeOf();
    const repointedDoc = createDebtDocument({
      debtFile,
      entry: { ...clockDebtEntry, file: moved },
    });
    const recordsEditor = {
      ...createAddingEditor({ added: [] }),
      documentsWithRepointed: vi
        .fn<RecordsEditor["documentsWithRepointed"]>()
        .mockReturnValue({ outcome: "ok", value: [repointedDoc] }),
    };
    const debtRequest = {
      ports: {
        recordsFolder: input.recordsFolder,
        recordsEditor,
        source: sourceOf({ documents: [debtDocument] }),
        store,
      },
      run: {
        engines: createCheckEngines({ catalogues: [input.reportCatalogue] }),
        ...request,
        records: [heldClockDebt],
        report: { ...request.report, findings: [] },
        moved: [{ place: heldClockDebt.place, file: moved }],
      },
    };
    return { debtRequest, recordsEditor, apply, debtDocument, repointedDoc, heldClockDebt };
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
    const debtDocument = createDebtDocument({ debtFile: input.debtFile, entry: clockDebtEntry });
    const request = createRequest({ clockFinding });
    const recordsEditor = createAddingEditor({ added: [debtDocument] });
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
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store: storeOf().store,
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
    return { debtRequest, recordsEditor, clockDebtEntry };
  };

  it("reports a missing engine run without asking the records editor to write debt", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: ORDER_RECORDING_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const request = createRequest({ clockFinding });
    const { apply, store } = storeOf();
    const recordsEditor = createAddingEditor({ added: [] });

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        recordsEditor,
        source: sourceOf({ documents: [] }),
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
        unraised: [],
        increased: [],
      },
    });
    expect(recordsEditor.documentsWithAdded).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it("writes one debt record under hone-records/debt for the symptom and check, as the editor adds it", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
    const request = createRequest({ clockFinding });
    const { apply, store } = storeOf();
    const recordsEditor = createAddingEditor({ added: [debtDocument] });

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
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
        unraised: [],
        increased: [],
      },
    });
    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith(
      expect.objectContaining({
        documents: [],
        additions: [{ file: DEBT_FILE, entry: clockDebtEntry }],
      }),
    );
    expect(apply).toHaveBeenCalledWith({ edit: { write: [debtDocument], remove: [] } });
  });

  it("writes the debt record under the records folder the ports carry", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
    const request = createRequest({ clockFinding });
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const { store } = storeOf();
    const recordsEditor = createAddingEditor({ added: [debtDocument] });

    recordDebt({
      ports: {
        recordsFolder: recordsFolder.value,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store,
      },
      run: { ...request, engines: createCheckEngines({ catalogues: [reportCatalogue] }) },
    });
    const added = vi.mocked(recordsEditor.documentsWithAdded).mock.calls;

    expect(added).toEqual([
      [
        {
          documents: [],
          additions: [
            { file: "config/records/debt/date-used-directly.json", entry: clockDebtEntry },
          ],
        },
      ],
    ]);
  });

  it("repoints each record the run found held at a moved path, with no finding to record", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { clockCheck, reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({
      entries: [ORDER_FILE, DEBT_FILE, RECORDS_FOLDER, "src/charges/charge-order.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile, recordsFolder, moved] = paths.value;
    const { debtRequest, recordsEditor, debtDocument, heldClockDebt } = createRepointingDebt({
      clockCheck,
      reportCatalogue,
      orderFile,
      debtFile,
      recordsFolder,
      moved,
    });

    const recorded = recordDebt(debtRequest);

    expect({
      recorded,
      repointed: recordsEditor.documentsWithRepointed.mock.calls,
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
    });
  });

  it("writes the repointed document the editor returns, recounting and adding nothing beside it", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { clockCheck, reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({
      entries: [ORDER_FILE, DEBT_FILE, RECORDS_FOLDER, "src/charges/charge-order.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile, recordsFolder, moved] = paths.value;
    const { debtRequest, recordsEditor, apply, repointedDoc } = createRepointingDebt({
      clockCheck,
      reportCatalogue,
      orderFile,
      debtFile,
      recordsFolder,
      moved,
    });

    recordDebt(debtRequest);

    const recounts = vi.mocked(recordsEditor.mapRecountsToDocuments).mock.calls;
    const added = vi.mocked(recordsEditor.documentsWithAdded).mock.calls;

    expect({ recounts, added, stored: apply.mock.calls }).toEqual({
      recounts: [[{ documents: [repointedDoc], recounts: [] }]],
      added: [[{ documents: [repointedDoc], additions: [] }]],
      stored: [[{ edit: { write: [repointedDoc], remove: [] } }]],
    });
  });

  it("lowers each count the run reports as over-counted, with no new finding to record, writing the recounted document", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue, clockCheck } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
    const heldClockDebt = createHeldClockDebt({ clockCheck, debtFile, orderFile });
    const request = createRequest({ clockFinding });
    const { apply, store } = storeOf();
    const { place } = heldClockDebt;
    const debt: StatedDebt = { ...heldClockDebt.record, findings: 3 };
    const recountedDocument: RecordsDocument = { ...debtDocument };
    const recordsEditor = {
      ...createAddingEditor({ added: [] }),
      mapRecountsToDocuments: vi
        .fn<RecordsEditor["mapRecountsToDocuments"]>()
        .mockReturnValue({ outcome: "ok", value: [recountedDocument] }),
    };

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        recordsEditor,
        source: sourceOf({ documents: [debtDocument] }),
        store,
      },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
        ...request,
        records: [{ place, record: debt }],
        report: {
          ...request.report,
          findings: [],
          stale: [
            { kind: "record", record: { ...OVER_COUNTED, place, debt, recorded: 3, answered: 1 } },
          ],
        },
      },
    });
    const added = vi.mocked(recordsEditor.documentsWithAdded).mock.calls;

    expect({
      recorded,
      recounts: recordsEditor.mapRecountsToDocuments.mock.calls,
      added,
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

  it("writes what the run answers for a pair the comparison baselined on a touched file", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { clockCheck, reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const debtDocument = createDebtDocument({
      debtFile,
      entry: createClockEntry({ orderFile }),
    });
    const request = createRequest({ clockFinding });
    const { apply, store } = storeOf();
    const heldClockDebt = createHeldClockDebt({ clockCheck, debtFile, orderFile });
    const { place } = heldClockDebt;
    const debt: StatedDebt = { ...heldClockDebt.record, findings: 1 };
    const recordsEditor = {
      ...createAddingEditor({ added: [] }),
      mapRecountsToDocuments: vi
        .fn<RecordsEditor["mapRecountsToDocuments"]>()
        .mockReturnValue({ outcome: "ok", value: [debtDocument] }),
    };

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        recordsEditor,
        source: sourceOf({ documents: [debtDocument] }),
        store,
      },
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
        value: { ...NO_EFFECTS, recounted: [{ place, debt, findings: 4 }] },
      },
      recounts: [[{ documents: [debtDocument], recounts: [{ place, findings: 4 }] }]],
      stored: 1,
    });
  });

  it("counts new debt by the run's count of findings debt answers on its check and file, which can exceed its unanswered findings", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
    const request = createRequest({ clockFinding });
    const { store } = storeOf();
    const recordsEditor = createAddingEditor({ added: [debtDocument] });
    const secondClock: CheckFinding = { ...clockFinding, anchor: { line: 30, column: 2 } };

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        recordsEditor,
        source: sourceOf({ documents: [] }),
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

    const added = vi.mocked(recordsEditor.documentsWithAdded).mock.calls;

    expect({ recorded, added }).toEqual({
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
          unraised: [],
          increased: [],
        },
      },
      added: [
        [
          {
            documents: [],
            additions: [{ file: DEBT_FILE, entry: { ...clockDebtEntry, findings: 2 } }],
          },
        ],
      ],
    });
  });

  it("records debt for a finding answered only beside debt, by a carried authorised location bound to an outside party, so the count matches what the comparison observes", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { clockCheck, reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({
      entries: [...DEBT_PATHS, LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile, recordsFolder, locationFile] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: createClockEntry({ orderFile }) });
    const request = createRequest({ clockFinding });
    const carriedLocation: PlacedRecord = {
      place: { file: locationFile, index: 0 },
      record: {
        kind: "authorised-location",
        symptom: DATE_USED_DIRECTLY,
        reach: { reaches: "one-check", check: clockCheck },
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
    const answered = [{ finding: clockFinding, by: [carriedLocation] }];

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        recordsEditor: createAddingEditor({ added: [debtDocument] }),
        source: sourceOf({ documents: [] }),
        store: storeOf().store,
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
      unraised: [],
      increased: [],
    });
  });

  it("writes the run's count, which counts the inline disable the record will hold beside the finding", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile, recordsFolder] = paths.value;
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

  it("asks the editor to add the record with the run's count, which counts the inline disable", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile, recordsFolder] = paths.value;
    const { debtRequest, recordsEditor, clockDebtEntry } = createInlineDisableDebt({
      reportCatalogue,
      orderFile,
      debtFile,
      recordsFolder,
    });
    const added = vi.mocked(recordsEditor.documentsWithAdded);

    recordDebt(debtRequest);

    expect(added.mock.calls).toEqual([
      [
        {
          documents: [],
          additions: [{ file: DEBT_FILE, entry: { ...clockDebtEntry, findings: 2 } }],
        },
      ],
    ]);
  });

  it("fails with the records-folder failure when the symptom's name cannot name a records file", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { clockCheck, castCheck } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: ORDER_RECORDING_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const request = createRequest({ clockFinding });
    const unnameable: Symptom = { ...DATE_USED_DIRECTLY, name: "Not A Name" };
    const recordsEditor = createAddingEditor({ added: [] });

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store: storeOf().store,
      },
      run: {
        engines: createCheckEngines({
          catalogues: [{ checks: [{ ...clockCheck, symptom: unnameable }, castCheck] }],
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
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { clockCheck, castCheck } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: ORDER_RECORDING_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const clockDebtEntry = createClockEntry({ orderFile });
    const request = createRequest({ clockFinding });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamSymptom: Symptom = { ...DATE_USED_DIRECTLY, ruleSet: acme };
    const recordsEditor = createAddingEditor({ added: [] });

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        recordsEditor,
        source: sourceOf({ documents: [] }),
        store: storeOf().store,
      },
      run: {
        engines: createCheckEngines({
          catalogues: [{ checks: [{ ...clockCheck, symptom: teamSymptom }, castCheck] }],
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
        unraised: [],
        increased: [],
      },
    });
    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith(
      expect.objectContaining({
        additions: [
          { file: "hone-records/acme/debt/date-used-directly.json", entry: clockDebtEntry },
        ],
      }),
    );
  });

  it("prints a nested configuration result without writing debt the projection cannot apply", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({
      entries: [ORDER_FILE, RECORDS_FOLDER, "src/orders", "src"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFolder, folder, selectionFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const request = createRequest({ clockFinding });
    const { apply, store } = storeOf();
    const unprojected = { folder, selectionFolder };

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        recordsEditor: createAddingEditor({ added: [] }),
        source: sourceOf({ documents: [] }),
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
            file: ORDER_FILE,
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

  it("writes nothing beside carried debt the run refused as changed since its base, leaving the refusal for the person to settle", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue, clockCheck } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
    const heldClockDebt = createHeldClockDebt({ clockCheck, debtFile, orderFile });
    const request = createRequest({ clockFinding });
    const { apply, store } = storeOf();

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        recordsEditor: createAddingEditor({ added: [] }),
        source: sourceOf({ documents: [debtDocument] }),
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
          unraised: [],
          increased: [],
        },
      },
      applied: [],
    });
  });

  it("writes nothing the second time, when the first run's records are held", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue, clockCheck } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
    const heldClockDebt = createHeldClockDebt({ clockCheck, debtFile, orderFile });
    const request = createRequest({ clockFinding });
    const { apply, store } = storeOf();

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        recordsEditor: createAddingEditor({ added: [] }),
        source: sourceOf({ documents: [debtDocument] }),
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
        unraised: [],
        increased: [],
      },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("names each check whose total across the changed files grew past landing under no-new-findings, writing nothing, when debt answers every finding", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: ORDER_RECORDING_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const request = createRequest({ clockFinding });
    const landingRevisionCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(landingRevisionCommit.outcome === "ok");
    const { apply, store } = storeOf();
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
        { check: "date-used-directly#clock-sources", landing: 4, observed: 5, files: [orderFile] },
        { check: "claimed-type#cast-expressions", landing: 2, observed: 2, files: [orderFile] },
      ],
    };

    const recorded = recordDebt({
      ports: {
        recordsFolder,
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

  it.each<{
    readonly assessed: string;
    readonly touched: (request: {
      readonly touchedFile: RepoPath;
      readonly newFile: RepoPath;
    }) => TouchedSet;
  }>([
    { assessed: "this run assesses forfeiture", touched: createNewAndWebhookChanged },
    { assessed: "another run assesses forfeiture", touched: () => LEFT_TO_ANOTHER_RUN },
    {
      assessed: "no base was given",
      touched: () => ({ measured: "no", base: { state: "not-given" } }),
    },
  ])(
    "writes debt on a file the change changed when $assessed, leaving forfeiture to the check",
    ({ touched }) => {
      const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
      assert(addresses.outcome === "ok");
      const [clockSources, castExpressions] = addresses.value;
      const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
      const paths = everyOk({
        entries: [ORDER_FILE, NEW_FILE, TOUCHED_FILE, WEBHOOK_DEBT_FILE, RECORDS_FOLDER] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [orderFile, newFile, touchedFile, debtFile, recordsFolder] = paths.value;
      const touchedFinding = createTouchedFinding({ touchedFile });
      const webhookDebtEntry = createWebhookDebtEntry({ touchedFile });
      const webhookDebtDocument = createDebtDocument({ debtFile, entry: webhookDebtEntry });
      const request = createRequest({ clockFinding: createClockFinding({ orderFile }) });
      const { apply, store } = storeOf();
      const recordsEditor = createAddingEditor({ added: [webhookDebtDocument] });

      const recorded = recordDebt({
        ports: {
          recordsFolder,
          recordsEditor,
          source: sourceOf({ documents: [] }),
          store,
        },
        run: {
          engines: createCheckEngines({ catalogues: [reportCatalogue] }),
          ...request,
          report: {
            ...request.report,
            findings: [touchedFinding],
            debtFindingCounts: createFindingCounts({ findings: [touchedFinding] }),
          },
          touched: touched({ touchedFile, newFile }),
        },
      });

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
          unraised: [],
          increased: [],
        },
      });
      expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith(
        expect.objectContaining({
          documents: [],
          additions: [{ file: WEBHOOK_DEBT_FILE, entry: webhookDebtEntry }],
        }),
      );
      expect(apply).toHaveBeenCalledWith({ edit: { write: [webhookDebtDocument], remove: [] } });
    },
  );

  it("gives a line to a finding it cannot record debt for, and records the others", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const uncataloguedFinding = createUncataloguedFinding({ clockFinding });
    const entry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry });
    const request = createRequest({ clockFinding });
    const { apply, store } = storeOf();
    const recordsEditor = createAddingEditor({ added: [debtDocument] });

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        recordsEditor,
        source: sourceOf({ documents: [] }),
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
        unraised: [],
        increased: [],
      },
    });
    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith(
      expect.objectContaining({ documents: [], additions: [{ file: DEBT_FILE, entry }] }),
    );
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it("writes nothing when every finding is one it cannot record debt for", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: ORDER_RECORDING_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const uncataloguedFinding = createUncataloguedFinding({ clockFinding });
    const request = createRequest({ clockFinding });
    const { apply, store } = storeOf();
    const recordsEditor = createAddingEditor({ added: [] });

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        recordsEditor,
        source: sourceOf({ documents: [] }),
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
        unraised: [],
        increased: [],
      },
    });
    expect(recordsEditor.documentsWithAdded).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it("writes nothing, reads nothing and prints nothing when the run left nothing unanswered", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: ORDER_RECORDING_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const request = createRequest({ clockFinding });
    const { apply, store } = storeOf();
    const source = sourceOf({ documents: [] });

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        recordsEditor: createAddingEditor({ added: [] }),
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
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { clockCheck, reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
    const request = createRequest({ clockFinding });
    const { apply, store } = storeOf();
    const heldClockDebt = createHeldClockDebt({ clockCheck, debtFile, orderFile });
    const counted = {
      place: heldClockDebt.place,
      debt: { ...heldClockDebt.record, findings: 2 },
    };
    const recordsEditor = {
      ...createAddingEditor({ added: [] }),
      mapRecountsToDocuments: vi
        .fn<RecordsEditor["mapRecountsToDocuments"]>()
        .mockReturnValue({ outcome: "ok", value: [debtDocument] }),
    };

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        recordsEditor,
        source: sourceOf({ documents: [debtDocument] }),
        store,
      },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
        ...request,
        report: {
          ...request.report,
          findings: [],
          stale: [
            { kind: "record", record: { ...OVER_COUNTED, ...counted, recorded: 2, answered: 1 } },
          ],
          debtCounts: [{ ...counted, ...CLOCK_ANSWERED_ONCE }],
        },
        touched: UNMEASURED,
      },
    });

    expect({ recorded, stored: apply.mock.calls }).toEqual({
      recorded: {
        outcome: "ok",
        value: { ...NO_EFFECTS, recounted: [{ ...counted, findings: 1 }] },
      },
      stored: [[{ edit: { write: [debtDocument], remove: [] } }]],
    });
  });

  it("replaces whole-symptom debt on an untouched file with counted debt per check under no-new-findings, adding them and removing it", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
    const wholeClockCount = createWholeClockCount({ debtFile, orderFile });
    const wholeClockReplaced = createWholeClockReplaced({ wholeClockCount });
    const clockSourcesAddition = createClockSourcesAddition({ debtFile, orderFile });
    const request = createRequest({ clockFinding });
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
        recordsFolder,
        recordsEditor,
        source: sourceOf({ documents: [debtDocument] }),
        store,
      },
      run: {
        engines: createCheckEngines({ catalogues: [reportCatalogue] }),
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
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: ORDER_RECORDING_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const request = createRequest({ clockFinding });
    const { apply, store } = storeOf();

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        recordsEditor: createAddingEditor({ added: [] }),
        source: sourceOf({ documents: [] }),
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
      error: { kind: "git-failed", detail: "bad revision" },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("fails naming the revision that shares no history with HEAD", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: ORDER_RECORDING_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const request = createRequest({ clockFinding });
    const { apply, store } = storeOf();

    const recorded = recordDebt({
      ports: {
        recordsFolder,
        recordsEditor: createAddingEditor({ added: [] }),
        source: sourceOf({ documents: [] }),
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
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: DEBT_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile, recordsFolder] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
    const request = createRequest({ clockFinding });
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
        recordsFolder,
        recordsEditor: createAddingEditor({ added: [debtDocument] }),
        source: sourceOf({ documents: [] }),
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
    const paths = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile] = paths.value;
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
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
          removed: [{ place: { file: DEBT_FILE, index: 0 }, reason: "paid" }],
          recounted: [],
          unraised: [],
        },
        records: [],
      },
    });
    expect(recordsEditor.documentsWithRemoved).toHaveBeenCalledWith({
      documents: [debtDocument],
      places: [{ file: DEBT_FILE, index: 0 }],
    });
    expect(apply).toHaveBeenCalledWith({ edit: { write: [], remove: [DEBT_FILE] } });
  });

  it("removes a stale authorised location in the same edit as the debt, giving it back beside the debt", () => {
    const paths = everyOk({
      entries: [ORDER_FILE, NEW_FILE, DEBT_FILE, LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, newFile, debtFile, locationFile] = paths.value;
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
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

    const removedFrom = vi.mocked(recordsEditor.documentsWithRemoved).mock.calls;

    expect({
      pruned,
      removedFrom,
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
      removedFrom: [[{ documents: [debtDocument], places: [paidDebt.place, staleLocation.place] }]],
      applied: [[{ edit: { write: [], remove: [DEBT_FILE, LOCATION_FILE] } }]],
    });
  });

  it("writes nothing when the report lists nothing to remove", () => {
    const paths = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile] = paths.value;
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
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
    const paths = everyOk({
      entries: [ORDER_FILE, NEW_FILE, TOUCHED_FILE, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, newFile, touchedFile, debtFile] = paths.value;
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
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
      document: { version: 2, records: [{ ...clockDebtEntry, findings: 1 }] },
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

  it("raises a count of 0 on an untouched file to what the run answers, and gives back the one it leaves on a touched file", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { clockCheck } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({
      entries: [ORDER_FILE, NEW_FILE, TOUCHED_FILE, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, newFile, touchedFile, debtFile] = paths.value;
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
    const newAndWebhookChanged = createNewAndWebhookChanged({ touchedFile, newFile });
    const { apply, store } = storeOf();
    const heldClockDebt = createHeldClockDebt({ clockCheck, debtFile, orderFile });
    const debt: StatedDebt = { ...heldClockDebt.record, findings: 0 };
    const untouched = { place: heldClockDebt.place, debt };
    const touched = { place: { file: debtFile, index: 1 }, debt: { ...debt, file: touchedFile } };
    const recordsEditor = createRemovingEditor({
      edit: { write: [], remove: [] },
      recounted: [debtDocument],
    });
    const recount = vi.mocked(recordsEditor.mapRecountsToDocuments);
    const checks = [{ check: "date-used-directly#clock-sources", answered: 1 }] as const;

    const pruned = pruneDebt({
      ports: { recordsEditor, source: sourceOf({ documents: [debtDocument] }), store },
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
      baselined: [],
    });

    expect({ pruned, recounts: recount.mock.calls, stored: apply.mock.calls }).toEqual({
      pruned: {
        outcome: "ok",
        value: {
          debts: {
            removed: [],
            recounted: [{ ...untouched, findings: 1, raisedFrom: 0 }],
            unraised: [{ ...touched, answered: 1, recorded: 0 }],
          },
          records: [],
        },
      },
      recounts: [
        [
          {
            documents: [debtDocument],
            recounts: [{ place: untouched.place, findings: 1 }],
          },
        ],
      ],
      stored: [[{ edit: { write: [debtDocument], remove: [] } }]],
    });
  });

  it("raises the count of a pair the comparison baselined on a touched file to what the run answers", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { clockCheck } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile] = paths.value;
    const clockFinding = createClockFinding({ orderFile });
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
    const { apply, store } = storeOf();
    const place: RecordPlace = { file: debtFile, index: 0 };
    const debt: StatedDebt = {
      kind: "debt",
      symptom: DATE_USED_DIRECTLY,
      reach: { reaches: "one-check", check: clockCheck },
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
            checks: [{ check: clockFinding.check, answered: 4 }],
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
          debts: { removed: [], recounted: [{ place, debt, findings: 4 }], unraised: [] },
          records: [],
        },
      },
      recounts: [[{ documents: [debtDocument], recounts: [{ place, findings: 4 }] }]],
      stored: [[{ edit: { write: [debtDocument], remove: [] } }]],
    });
  });

  it("replaces whole-symptom debt on an untouched file under no-new-findings, adding the counted debt and removing the record", () => {
    const paths = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile] = paths.value;
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
    const wholeClockCount = createWholeClockCount({ debtFile, orderFile });
    const wholeClockReplaced = createWholeClockReplaced({ wholeClockCount });
    const clockSourcesAddition = createClockSourcesAddition({ debtFile, orderFile });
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

  it("recounts before removing, handing the removal the recounted documents, and applies the edit once", () => {
    const paths = everyOk({ entries: [ORDER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [orderFile, debtFile] = paths.value;
    const clockDebtEntry = createClockEntry({ orderFile });
    const debtDocument = createDebtDocument({ debtFile, entry: clockDebtEntry });
    const paidDebt = createPaidDebt({ debtFile, orderFile });
    const { apply, store } = storeOf();
    const counted = {
      place: { file: debtFile, index: 1 },
      debt: { ...paidDebt.record, findings: 3 },
    };
    const recountedDocument: RecordsDocument = {
      file: debtFile,
      document: { version: 2, records: [clockDebtEntry, { ...clockDebtEntry, findings: 1 }] },
    };
    const removedDocument: RecordsDocument = {
      file: debtFile,
      document: { version: 2, records: [{ ...clockDebtEntry, findings: 1 }] },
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

    const removedFrom = vi.mocked(recordsEditor.documentsWithRemoved).mock.calls;

    expect({
      pruned,
      removedFrom,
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

const createHeldLocation = (request: {
  readonly place: RecordPlace;
  readonly touchedFile: RepoPath;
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
      whyChain: { ...CAUSAL_WHY_CHAIN, rootEvidence: "an earlier grep" },
    },
  },
});

const createGivenLocation = (request: {
  readonly place: RecordPlace;
  readonly touchedFile: RepoPath;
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
      whyChain: CAUSAL_WHY_CHAIN,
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

const createAuthorisedDocument = (request: {
  readonly authorisedFile: RepoPath;
  readonly touchedFile: RepoPath;
}): RecordsDocument => ({
  file: request.authorisedFile,
  document: {
    version: 2,
    records: [
      {
        answers: "claimed-type",
        file: request.touchedFile,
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
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: AUTHORISING_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [touchedFile, authorisedFile, recordsFolder] = paths.value;
    const authoriseRequest = createAuthoriseRequest({ touchedFile });
    const authorisedDocument = createAuthorisedDocument({ authorisedFile, touchedFile });
    const additionPlace = { file: authorisedFile, index: 0 };
    const { apply, store } = storeOf();

    const authorised = authorise({
      ports: {
        recordsFolder,
        catalogue: reportCatalogue,
        content: createRuleContent({
          catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
        }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: createAuthorisingEditor({ added: [authorisedDocument], additionPlace }),
        source: sourceOf({ documents: [] }),
        store,
      },
      intent: "add",
      request: authoriseRequest,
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
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: AUTHORISING_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [touchedFile, authorisedFile, recordsFolder] = paths.value;
    const authoriseRequest = createAuthoriseRequest({ touchedFile });
    const authorisedDocument = createAuthorisedDocument({ authorisedFile, touchedFile });
    const additionPlace = { file: authorisedFile, index: 0 };
    const { apply, store } = storeOf();

    const authorised = authorise({
      ports: {
        recordsFolder,
        catalogue: reportCatalogue,
        content: createRuleContent({
          catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
        }),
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
        recordsEditor: createAuthorisingEditor({ added: [authorisedDocument], additionPlace }),
        source: sourceOf({ documents: [] }),
        store,
      },
      intent: "add",
      request: { ...authoriseRequest, rootCause: "no" },
    });

    expect(authorised).toMatchObject({
      outcome: "ok",
      value: { intent: "add", authorising: { judged: "refused" } },
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("writes nothing for a record already held", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: AUTHORISING_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [touchedFile, authorisedFile, recordsFolder] = paths.value;
    const authoriseRequest = createAuthoriseRequest({ touchedFile });
    const authorisedDocument = createAuthorisedDocument({ authorisedFile, touchedFile });
    const additionPlace = { file: authorisedFile, index: 0 };
    const { apply, store } = storeOf();

    const authorised = authorise({
      ports: {
        recordsFolder,
        catalogue: reportCatalogue,
        content: createRuleContent({
          catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
        }),
        recordsReader: readerRefusing({
          refused: [
            {
              place: { file: authorisedFile, index: 0 },
              refusals: [{ kind: "duplicate", of: { file: authorisedFile, index: 1 } }],
            },
          ],
        }),
        recordsEditor: createAuthorisingEditor({ added: [authorisedDocument], additionPlace }),
        source: sourceOf({ documents: [authorisedDocument] }),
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

  it("with the intent to repoint, writes the held location with only its evidence replaced", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: AUTHORISING_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [touchedFile, authorisedFile, recordsFolder] = paths.value;
    const authorisedDocument = createAuthorisedDocument({ authorisedFile, touchedFile });
    const heldPlace = { file: authorisedFile, index: 1 };
    const additionPlace = { file: authorisedFile, index: 0 };
    const { apply, store } = storeOf();
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            records: [createHeldLocation({ place: heldPlace, touchedFile })],
            refused: [{ place: additionPlace, refusals: [{ kind: "duplicate", of: heldPlace }] }],
            notes: [],
            base: { measured: "no", base: { state: "not-given" } },
          },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            records: [createGivenLocation({ place: heldPlace, touchedFile })],
            refused: [],
            notes: [],
            base: { measured: "no", base: { state: "not-given" } },
          },
        }),
    };

    const authorised = authorise({
      ports: {
        recordsFolder,
        catalogue: reportCatalogue,
        content: createRuleContent({
          catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
        }),
        recordsReader,
        recordsEditor: createAuthorisingEditor({ added: [authorisedDocument], additionPlace }),
        source: sourceOf({ documents: [authorisedDocument] }),
        store,
      },
      intent: "repoint",
      request: createAuthoriseRequest({ touchedFile }),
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
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: AUTHORISING_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [touchedFile, authorisedFile, recordsFolder] = paths.value;
    const authoriseRequest = createAuthoriseRequest({ touchedFile });
    const authorisedDocument = createAuthorisedDocument({ authorisedFile, touchedFile });
    const additionPlace = { file: authorisedFile, index: 0 };
    const { apply, store } = storeOf();

    const authorised = authorise({
      ports: {
        recordsFolder,
        catalogue: reportCatalogue,
        content: createRuleContent({
          catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
        }),
        recordsReader: READER_HOLDING_NOTHING,
        recordsEditor: createAuthorisingEditor({ added: [authorisedDocument], additionPlace }),
        source: sourceOf({ documents: [] }),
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

  it("fails, without reading, when the records folder cannot be read", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
    const paths = everyOk({ entries: AUTHORISING_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [touchedFile, authorisedFile, recordsFolder] = paths.value;
    const authoriseRequest = createAuthoriseRequest({ touchedFile });
    const authorisedDocument = createAuthorisedDocument({ authorisedFile, touchedFile });
    const additionPlace = { file: authorisedFile, index: 0 };
    const { apply, store } = storeOf();
    const recordsReader = readerHolding({ records: [] });

    const authorised = authorise({
      ports: {
        recordsFolder,
        catalogue: reportCatalogue,
        content: createRuleContent({
          catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
        }),
        recordsReader,
        recordsEditor: createAuthorisingEditor({ added: [authorisedDocument], additionPlace }),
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
      request: authoriseRequest,
    });

    expect(authorised).toEqual({
      outcome: "failed",
      error: {
        kind: "records-folder",
        failure: { kind: "records-folder-unreadable", folder: RECORDS_FOLDER, detail: "EACCES" },
      },
    });
    expect(recordsReader.recordsReadingOf).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it.each(["add", "repoint"] as const)(
    "with the intent to %s, judges the location in the records folder the ports carry",
    (intent) => {
      const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
      assert(addresses.outcome === "ok");
      const [clockSources, castExpressions] = addresses.value;
      const { reportCatalogue } = createReportFixtures({ clockSources, castExpressions });
      const paths = everyOk({
        entries: [TOUCHED_FILE, AUTHORISED_FILE] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [touchedFile, authorisedFile] = paths.value;
      const authoriseRequest = createAuthoriseRequest({ touchedFile });
      const additionPlace = { file: authorisedFile, index: 0 };
      const recordsFolder = createRepoPath("config/records");
      assert(recordsFolder.outcome === "ok");
      const { store } = storeOf();
      const recordsEditor = createAuthorisingEditor({ added: [], additionPlace });

      authorise({
        ports: {
          recordsFolder: recordsFolder.value,
          catalogue: reportCatalogue,
          content: createRuleContent({
            catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
          }),
          recordsReader: READER_HOLDING_NOTHING,
          recordsEditor,
          source: sourceOf({ documents: [] }),
          store,
        },
        intent,
        request: authoriseRequest,
      });
      const added = vi.mocked(recordsEditor.documentsWithAdded).mock.calls;

      expect(added).toMatchObject([
        [{ additions: [{ file: "config/records/authorised-locations/claimed-type.json" }] }],
      ]);
    },
  );
});
