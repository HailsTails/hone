import { assert, describe, expect, it, vi } from "vitest";

import type {
  Check,
  Engine,
  Rule,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type {
  RecordPlace,
  RecordRefusal,
  RecordsDocument,
  RecordsDocumentRefusal,
} from "../../domain/records/hone-records/hone-record.ts";
import type { WhyChain } from "../../domain/records/why-chain.ts";
import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../domain/rule-set/create-clause-address.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import type { AuthoriseRequest } from "../ports/authorising.ts";
import type { RecordsEditFailure, RecordsEditor } from "../ports/records/records-editor.ts";
import type { RecordsReader } from "../ports/records/records-reader.ts";
import { createAuthorising } from "./authorising.ts";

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

const ESLINT_ENGINE: Engine = { name: "eslint" };

const DECLARED_NOT_ASSERTED: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "declared-not-asserted",
  title: "Declared, not asserted",
  principle: { ruleSet: TOOL_RULE_SET, name: "one-place-decides", title: "One place decides" },
  standing: "accepted",
};

const AUTHORISED_LOCATION: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const DEBT: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const CLAIMED_TYPE: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "claimed-type",
  title: "Claimed type",
  seen: "A cast.",
  mayIndicate: [
    {
      case: {
        ruleSet: TOOL_RULE_SET,
        name: "gives-a-value-its-type",
        title: "Gives a value its type",
        standing: "accepted",
        owes: [{ kind: "rule", rule: DECLARED_NOT_ASSERTED }],
      },
      situation: "or needs it narrower",
      points: [{ kind: "rule", rule: DECLARED_NOT_ASSERTED }],
    },
  ],
  breachUsuallySits: "at the producer",
  recipes: [],
  correctUses: [{ situation: "a schema proves the type", kind: AUTHORISED_LOCATION, binds: [] }],
};

const CAST_CHECK = {
  name: "cast-expressions",
  symptom: CLAIMED_TYPE,
  page: "claimed-type/cast-expressions.md",
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const createReportCatalogue = (request: {
  readonly castExpressions: ClauseAddress;
}): SymptomCatalogue => ({
  principles: [{ ruleSet: TOOL_RULE_SET, name: "one-place-decides", title: "One place decides" }],
  rules: [DECLARED_NOT_ASSERTED],
  cases: [CLAIMED_TYPE.mayIndicate[0].case],
  recipes: [],
  recordKinds: [AUTHORISED_LOCATION, DEBT],
  symptoms: [CLAIMED_TYPE],
  clauses: [
    { clause: request.castExpressions, sight: { kind: "one-symptom", symptom: CLAIMED_TYPE } },
  ],
  checks: [{ ...CAST_CHECK, clause: request.castExpressions }],
  namedBans: [],
});

const WEBHOOK_FILE = repoPathOf("src/adapters/stripe-webhook.ts");

const OTHER_FILE = repoPathOf("src/adapters/other-webhook.ts");

const RECORDS_FILE = repoPathOf("hone-records/authorised-locations/claimed-type.json");

const UNRELATED_RECORDS_FILE = repoPathOf("hone-records/debt/claimed-type.json");

const REQUEST: AuthoriseRequest = {
  answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  file: WEBHOOK_FILE,
  case: "gives-a-value-its-type",
  owes: "declared-not-asserted",
  whys: CAUSAL_WHY_CHAIN.whys,
  rootCause: CAUSAL_WHY_CHAIN.rootCause,
  rootEvidence: CAUSAL_WHY_CHAIN.rootEvidence,
  readback: CAUSAL_WHY_CHAIN.readback,
  owner: CAUSAL_WHY_CHAIN.owner,
};

const WEBHOOK_ENTRY = {
  answers: "claimed-type",
  file: WEBHOOK_FILE,
  case: "gives-a-value-its-type",
  owes: "declared-not-asserted",
  whyChain: {
    whys: CAUSAL_WHY_CHAIN.whys,
    rootCause: CAUSAL_WHY_CHAIN.rootCause,
    rootEvidence: CAUSAL_WHY_CHAIN.rootEvidence,
    readback: CAUSAL_WHY_CHAIN.readback,
    owner: CAUSAL_WHY_CHAIN.owner,
  },
};

const OTHER_ENTRY = { ...WEBHOOK_ENTRY, file: OTHER_FILE };

const WEBHOOK_DOCUMENT: RecordsDocument = {
  file: RECORDS_FILE,
  document: { version: 2, records: [WEBHOOK_ENTRY] },
};

const BOTH_DOCUMENT: RecordsDocument = {
  file: RECORDS_FILE,
  document: { version: 2, records: [WEBHOOK_ENTRY, OTHER_ENTRY] },
};

const UNRELATED_DOCUMENT: RecordsDocument = {
  file: UNRELATED_RECORDS_FILE,
  document: { version: 2, records: [] },
};

const ADDED_PLACE: RecordPlace = { file: RECORDS_FILE, index: 0 };

const OTHER_PLACE: RecordPlace = { file: RECORDS_FILE, index: 1 };

const SHORT_ROOT_CAUSE_ISSUES = [
  { path: ["whyChain", "rootCause"], message: "a root cause names what is true today" },
];

const NOT_A_RECORDS_DOCUMENT: readonly RecordsDocumentRefusal[] = [
  { kind: "not-a-records-file", file: RECORDS_FILE },
];

const editorAdding = (request: {
  readonly added: ReturnType<RecordsEditor["documentsWithAdded"]>;
  readonly place: RecordPlace;
}): Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> => ({
  documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>().mockReturnValue(request.added),
  placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>().mockReturnValue(request.place),
});

const readerRefusing = (
  refused: readonly { readonly place: RecordPlace; readonly refusals: readonly RecordRefusal[] }[],
): Pick<RecordsReader, "recordsReadingOf"> => ({
  recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
    outcome: "ok",
    value: {
      records: [],
      refused,
      notes: [],
      base: { measured: "no", base: { state: "not-given" } },
    },
  }),
});

const READER_REFUSING_NOTHING = readerRefusing([]);

const EDITOR_WRITING_WEBHOOK = editorAdding({
  added: { outcome: "ok", value: [WEBHOOK_DOCUMENT] },
  place: ADDED_PLACE,
});

const EDIT_FAILURE: RecordsEditFailure = {
  kind: "records-documents",
  refusals: NOT_A_RECORDS_DOCUMENT,
};

type RefusalRow = { readonly refusal: RecordRefusal };

describe("the authorised location a person's arguments write", () => {
  it("writes one record from the arguments, with the why chain the person gave", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const authorising = createAuthorising({
      recordsFolder: recordsFolder.value,
      request: REQUEST,
      documents: [],
      catalogue: reportCatalogue,
      recordsReader: READER_REFUSING_NOTHING,
      recordsEditor: EDITOR_WRITING_WEBHOOK,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: { judged: "accepted", edit: { write: [WEBHOOK_DOCUMENT], remove: [] } },
    });
  });

  it("hands the editor the arguments as one entry for the symptom's authorised-locations file", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const recordsEditor = editorAdding({
      added: { outcome: "ok", value: [WEBHOOK_DOCUMENT] },
      place: ADDED_PLACE,
    });

    createAuthorising({
      recordsFolder: recordsFolder.value,
      request: REQUEST,
      documents: [],
      catalogue: reportCatalogue,
      recordsReader: READER_REFUSING_NOTHING,
      recordsEditor,
    });

    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith({
      documents: [],
      additions: [{ file: RECORDS_FILE, entry: WEBHOOK_ENTRY }],
    });
  });

  it("files a record that names one check under its symptom, and keeps the check in the record", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const recordsEditor = editorAdding({
      added: { outcome: "ok", value: [WEBHOOK_DOCUMENT] },
      place: ADDED_PLACE,
    });

    createAuthorising({
      recordsFolder: recordsFolder.value,
      request: {
        ...REQUEST,
        answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#cast-expressions" },
      },
      documents: [],
      catalogue: reportCatalogue,
      recordsReader: READER_REFUSING_NOTHING,
      recordsEditor,
    });

    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith({
      documents: [],
      additions: [
        {
          file: RECORDS_FILE,
          entry: { ...WEBHOOK_ENTRY, answers: "claimed-type#cast-expressions" },
        },
      ],
    });
  });

  it("hands the editor the outside party a symptom that binds one is authorised for", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const outsideImport: Symptom = {
      ...CLAIMED_TYPE,
      name: "outside-import-past-a-boundary",
      title: "Outside import past a boundary",
      correctUses: [
        {
          situation: "the adapter for that outside party",
          kind: AUTHORISED_LOCATION,
          binds: ["outside-party"],
        },
      ],
    };
    const recordsEditor = editorAdding({
      added: { outcome: "ok", value: [WEBHOOK_DOCUMENT] },
      place: ADDED_PLACE,
    });

    createAuthorising({
      recordsFolder: recordsFolder.value,
      request: {
        ...REQUEST,
        answers: {
          ruleSet: TOOL_RULE_SET,
          name: "outside-import-past-a-boundary#import-or-require",
        },
        outsideParty: "stripe",
      },
      documents: [],
      catalogue: { ...reportCatalogue, symptoms: [CLAIMED_TYPE, outsideImport] },
      recordsReader: READER_REFUSING_NOTHING,
      recordsEditor,
    });

    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith({
      documents: [],
      additions: [
        {
          file: repoPathOf("hone-records/authorised-locations/outside-import-past-a-boundary.json"),
          entry: {
            ...WEBHOOK_ENTRY,
            answers: "outside-import-past-a-boundary#import-or-require",
            outsideParty: "stripe",
          },
        },
      ],
    });
  });

  it("hands the editor the target type a symptom that binds one is authorised for", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const castSite: Symptom = {
      ...CLAIMED_TYPE,
      correctUses: [
        {
          situation: "the adapter whose outside contract forces it",
          kind: AUTHORISED_LOCATION,
          binds: ["target-type"],
        },
      ],
    };
    const recordsEditor = editorAdding({
      added: { outcome: "ok", value: [WEBHOOK_DOCUMENT] },
      place: ADDED_PLACE,
    });

    createAuthorising({
      recordsFolder: recordsFolder.value,
      request: { ...REQUEST, targetType: "ReadonlyArray<RowShape>" },
      documents: [],
      catalogue: { ...reportCatalogue, symptoms: [castSite] },
      recordsReader: READER_REFUSING_NOTHING,
      recordsEditor,
    });

    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith({
      documents: [],
      additions: [
        {
          file: repoPathOf("hone-records/authorised-locations/claimed-type.json"),
          entry: { ...WEBHOOK_ENTRY, targetType: "ReadonlyArray<RowShape>" },
        },
      ],
    });
  });

  it("hands the reader a location naming an outside party as given, and refuses it as the reader does on a symptom that binds none", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const recordsEditor = editorAdding({
      added: { outcome: "ok", value: [WEBHOOK_DOCUMENT] },
      place: ADDED_PLACE,
    });
    const refusal: RecordRefusal = {
      kind: "specific-not-bound",
      symptom: "claimed-type",
      specific: "outside-party",
    };

    const authorising = createAuthorising({
      recordsFolder: recordsFolder.value,
      request: {
        ...REQUEST,
        answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#cast-expressions" },
        outsideParty: "stripe",
      },
      documents: [],
      catalogue: reportCatalogue,
      recordsReader: readerRefusing([{ place: ADDED_PLACE, refusals: [refusal] }]),
      recordsEditor,
    });

    expect({ authorising, edited: vi.mocked(recordsEditor.documentsWithAdded).mock.calls }).toEqual(
      {
        authorising: { outcome: "ok", value: { judged: "refused", refusals: [refusal] } },
        edited: [
          [
            {
              documents: [],
              additions: [
                {
                  file: repoPathOf("hone-records/authorised-locations/claimed-type.json"),
                  entry: {
                    ...WEBHOOK_ENTRY,
                    answers: "claimed-type#cast-expressions",
                    outsideParty: "stripe",
                  },
                },
              ],
            },
          ],
        ],
      },
    );
  });

  it("hands the reader a location on a symptom with no authorised-location correct use, and refuses it as the reader does", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const loopKeyword: Symptom = {
      ...CLAIMED_TYPE,
      name: "loop-keyword",
      title: "Loop keyword",
      correctUses: [],
    };
    const recordsEditor = editorAdding({
      added: { outcome: "ok", value: [WEBHOOK_DOCUMENT] },
      place: ADDED_PLACE,
    });
    const refusal: RecordRefusal = { kind: "no-authorised-correct-use", symptom: "loop-keyword" };

    const authorising = createAuthorising({
      recordsFolder: recordsFolder.value,
      request: { ...REQUEST, answers: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
      documents: [],
      catalogue: { ...reportCatalogue, symptoms: [CLAIMED_TYPE, loopKeyword] },
      recordsReader: readerRefusing([{ place: ADDED_PLACE, refusals: [refusal] }]),
      recordsEditor,
    });

    expect({ authorising, edited: vi.mocked(recordsEditor.documentsWithAdded).mock.calls }).toEqual(
      {
        authorising: { outcome: "ok", value: { judged: "refused", refusals: [refusal] } },
        edited: [
          [
            {
              documents: [],
              additions: [
                {
                  file: repoPathOf("hone-records/authorised-locations/loop-keyword.json"),
                  entry: { ...WEBHOOK_ENTRY, answers: "loop-keyword" },
                },
              ],
            },
          ],
        ],
      },
    );
  });

  it.each<RefusalRow>([
    { refusal: { kind: "no-check-named", symptom: "claimed-type" } },
    { refusal: { kind: "scheme-party-stated", outsideParty: "node:" } },
    { refusal: { kind: "no-authorised-correct-use", symptom: "claimed-type" } },
  ])("refuses what the reading refuses as $refusal.kind, and writes nothing", ({ refusal }) => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const authorising = createAuthorising({
      recordsFolder: recordsFolder.value,
      request: REQUEST,
      documents: [],
      catalogue: reportCatalogue,
      recordsReader: readerRefusing([{ place: ADDED_PLACE, refusals: [refusal] }]),
      recordsEditor: EDITOR_WRITING_WEBHOOK,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: { judged: "refused", refusals: [refusal] },
    });
  });

  it("files a team's record in its rule set's authorised-locations folder, its address kept bare in the entry", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const recordsEditor = editorAdding({
      added: { outcome: "ok", value: [WEBHOOK_DOCUMENT] },
      place: ADDED_PLACE,
    });

    createAuthorising({
      recordsFolder: recordsFolder.value,
      request: {
        ...REQUEST,
        answers: { ruleSet: { name: acme.value }, name: "claimed-type" },
      },
      documents: [],
      catalogue: reportCatalogue,
      recordsReader: READER_REFUSING_NOTHING,
      recordsEditor,
    });

    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith({
      documents: [],
      additions: [
        { file: "hone-records/acme/authorised-locations/claimed-type.json", entry: WEBHOOK_ENTRY },
      ],
    });
  });

  it("adds to the records the file already holds, reading the other files beside the file it rewrote", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const recordsReader = readerRefusing([]);
    const recordsEditor = editorAdding({
      added: { outcome: "ok", value: [BOTH_DOCUMENT] },
      place: OTHER_PLACE,
    });

    const authorised = createAuthorising({
      recordsFolder: recordsFolder.value,
      request: { ...REQUEST, file: OTHER_FILE },
      documents: [WEBHOOK_DOCUMENT, UNRELATED_DOCUMENT],
      catalogue: reportCatalogue,
      recordsReader,
      recordsEditor,
    });

    expect(authorised).toEqual({
      outcome: "ok",
      value: { judged: "accepted", edit: { write: [BOTH_DOCUMENT], remove: [] } },
    });
    expect(recordsReader.recordsReadingOf).toHaveBeenCalledWith({
      documents: [UNRELATED_DOCUMENT, BOTH_DOCUMENT],
      catalogue: reportCatalogue,
      base: { measured: "no", base: { state: "not-given" } },
    });
  });

  it("writes nothing for a record the file already holds, and says where", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const authorising = createAuthorising({
      recordsFolder: recordsFolder.value,
      request: REQUEST,
      documents: [WEBHOOK_DOCUMENT],
      catalogue: reportCatalogue,
      recordsReader: readerRefusing([
        { place: OTHER_PLACE, refusals: [{ kind: "duplicate", of: ADDED_PLACE }] },
      ]),
      recordsEditor: editorAdding({
        added: { outcome: "ok", value: [BOTH_DOCUMENT] },
        place: OTHER_PLACE,
      }),
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: { judged: "already-held", heldIn: RECORDS_FILE },
    });
  });

  it("accepts the added record when the reading refuses only a record at another place", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const authorising = createAuthorising({
      recordsFolder: recordsFolder.value,
      request: REQUEST,
      documents: [],
      catalogue: reportCatalogue,
      recordsReader: readerRefusing([
        {
          place: OTHER_PLACE,
          refusals: [{ kind: "unknown-symptom", symptom: "no-such-symptom" }],
        },
      ]),
      recordsEditor: EDITOR_WRITING_WEBHOOK,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: { judged: "accepted", edit: { write: [WEBHOOK_DOCUMENT], remove: [] } },
    });
  });

  it("refuses a why chain the reading refuses at the added record's place, and writes nothing", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const authorising = createAuthorising({
      recordsFolder: recordsFolder.value,
      request: { ...REQUEST, rootCause: "no" },
      documents: [],
      catalogue: reportCatalogue,
      recordsReader: readerRefusing([
        {
          place: ADDED_PLACE,
          refusals: [{ kind: "form-refused", issues: SHORT_ROOT_CAUSE_ISSUES }],
        },
      ]),
      recordsEditor: EDITOR_WRITING_WEBHOOK,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: {
        judged: "refused",
        refusals: [{ kind: "form-refused", issues: SHORT_ROOT_CAUSE_ISSUES }],
      },
    });
  });

  it("refuses with every refusal at the added record's place, a duplicate among them included", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const authorising = createAuthorising({
      recordsFolder: recordsFolder.value,
      request: REQUEST,
      documents: [],
      catalogue: reportCatalogue,
      recordsReader: readerRefusing([
        {
          place: ADDED_PLACE,
          refusals: [
            { kind: "duplicate", of: OTHER_PLACE },
            { kind: "form-refused", issues: SHORT_ROOT_CAUSE_ISSUES },
          ],
        },
      ]),
      recordsEditor: EDITOR_WRITING_WEBHOOK,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: {
        judged: "refused",
        refusals: [
          { kind: "duplicate", of: OTHER_PLACE },
          { kind: "form-refused", issues: SHORT_ROOT_CAUSE_ISSUES },
        ],
      },
    });
  });

  it("refuses a symptom the reading does not find in the catalogue", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const authorising = createAuthorising({
      recordsFolder: recordsFolder.value,
      request: { ...REQUEST, answers: { ruleSet: TOOL_RULE_SET, name: "no-such-symptom" } },
      documents: [],
      catalogue: reportCatalogue,
      recordsReader: readerRefusing([
        {
          place: ADDED_PLACE,
          refusals: [{ kind: "unknown-symptom", symptom: "no-such-symptom" }],
        },
      ]),
      recordsEditor: EDITOR_WRITING_WEBHOOK,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: {
        judged: "refused",
        refusals: [{ kind: "unknown-symptom", symptom: "no-such-symptom" }],
      },
    });
  });

  it("refuses a symptom whose name cannot name a records file, and edits nothing", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const recordsEditor = editorAdding({
      added: { outcome: "ok", value: [WEBHOOK_DOCUMENT] },
      place: ADDED_PLACE,
    });

    const authorising = createAuthorising({
      recordsFolder: recordsFolder.value,
      request: { ...REQUEST, answers: { ruleSet: TOOL_RULE_SET, name: "Not A Name" } },
      documents: [],
      catalogue: reportCatalogue,
      recordsReader: READER_REFUSING_NOTHING,
      recordsEditor,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: {
        judged: "refused",
        refusals: [
          {
            kind: "not-a-records-name",
            folder: repoPathOf("hone-records/authorised-locations"),
            name: "Not A Name",
          },
        ],
      },
    });
    expect(recordsEditor.documentsWithAdded).not.toHaveBeenCalled();
  });

  it("fails, rather than rewrite, when a records file it would add to is not a records document", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const authorising = createAuthorising({
      recordsFolder: recordsFolder.value,
      request: REQUEST,
      documents: [{ file: RECORDS_FILE, document: { records: [] } }],
      catalogue: reportCatalogue,
      recordsReader: READER_REFUSING_NOTHING,
      recordsEditor: editorAdding({
        added: { outcome: "failed", error: EDIT_FAILURE },
        place: ADDED_PLACE,
      }),
    });

    expect(authorising).toEqual({ outcome: "failed", error: EDIT_FAILURE });
  });

  it("fails with the reading's refusals when the documents it would write cannot be read as records", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const reportCatalogue = createReportCatalogue({ castExpressions: castExpressions.value });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const authorising = createAuthorising({
      recordsFolder: recordsFolder.value,
      request: REQUEST,
      documents: [],
      catalogue: reportCatalogue,
      recordsReader: {
        recordsReadingOf: vi
          .fn<RecordsReader["recordsReadingOf"]>()
          .mockReturnValue({ outcome: "failed", error: NOT_A_RECORDS_DOCUMENT }),
      },
      recordsEditor: EDITOR_WRITING_WEBHOOK,
    });

    expect(authorising).toEqual({
      outcome: "failed",
      error: { kind: "records-documents", refusals: NOT_A_RECORDS_DOCUMENT },
    });
  });
});
