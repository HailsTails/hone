import { assert, describe, expect, it, vi } from "vitest";

import type {
  Check,
  Engine,
  RecordKind,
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
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../domain/rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../../domain/rule-set/rule-set-name-of.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { AuthoriseRequest } from "../ports/authorising.ts";
import type { RecordsEditFailure, RecordsEditor } from "../ports/records/records-editor.ts";
import type { RecordsReader } from "../ports/records/records-reader.ts";
import { authorisingOf } from "./authorising.ts";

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

const CAST_EXPRESSIONS = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-2"),
  clause: clauseIdOf("cast-expressions"),
};

const ESLINT_ENGINE: Engine = { name: "eslint" };

const DECLARED_NOT_ASSERTED: Rule = {
  name: "declared-not-asserted",
  title: "Declared, not asserted",
  principle: { name: "one-place-decides", title: "One place decides" },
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
  principles: [{ name: "one-place-decides", title: "One place decides" }],
  rules: [DECLARED_NOT_ASSERTED],
  cases: [CLAIMED_TYPE.mayIndicate[0].case],
  recipes: [],
  recordKinds: [AUTHORISED_LOCATION, DEBT],
  symptoms: [CLAIMED_TYPE],
  clauses: [{ clause: CAST_EXPRESSIONS, sight: { kind: "one-symptom", symptom: CLAIMED_TYPE } }],
  checks: [CAST_CHECK],
  namedBans: [],
};

const WEBHOOK_FILE = "src/adapters/stripe-webhook.ts";

const OTHER_FILE = "src/adapters/other-webhook.ts";

const RECORDS_FILE = "hone-records/authorised-locations/claimed-type.json";

const UNRELATED_RECORDS_FILE = "hone-records/debt/claimed-type.json";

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

const SHORT_ROOT_CAUSE_ISSUES = [
  { path: ["whyChain", "rootCause"], message: "a root cause names what is true today" },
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

const createAuthorisation = (paths: {
  readonly webhookFile: RepoPath;
  readonly recordsFile: RepoPath;
  readonly unrelatedRecordsFile: RepoPath;
}) => {
  const request: AuthoriseRequest = {
    answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
    file: paths.webhookFile,
    case: "gives-a-value-its-type",
    owes: "declared-not-asserted",
    whys: CAUSAL_WHY_CHAIN.whys,
    rootCause: CAUSAL_WHY_CHAIN.rootCause,
    rootEvidence: CAUSAL_WHY_CHAIN.rootEvidence,
    readback: CAUSAL_WHY_CHAIN.readback,
    owner: CAUSAL_WHY_CHAIN.owner,
  };
  const webhookDocument: RecordsDocument = {
    file: paths.recordsFile,
    document: { version: 2, records: [WEBHOOK_ENTRY] },
  };
  const bothDocument: RecordsDocument = {
    file: paths.recordsFile,
    document: { version: 2, records: [WEBHOOK_ENTRY, OTHER_ENTRY] },
  };
  const unrelatedDocument: RecordsDocument = {
    file: paths.unrelatedRecordsFile,
    document: { version: 2, records: [] },
  };
  const addedPlace: RecordPlace = { file: paths.recordsFile, index: 0 };
  const otherPlace: RecordPlace = { file: paths.recordsFile, index: 1 };
  const notARecordsDocument: readonly RecordsDocumentRefusal[] = [
    { kind: "not-a-records-file", file: paths.recordsFile },
  ];
  const editorWritingWebhook = editorAdding({
    added: { outcome: "ok", value: [webhookDocument] },
    place: addedPlace,
  });
  const editFailure: RecordsEditFailure = {
    kind: "records-documents",
    refusals: notARecordsDocument,
  };
  return {
    request,
    webhookDocument,
    bothDocument,
    unrelatedDocument,
    addedPlace,
    otherPlace,
    notARecordsDocument,
    editorWritingWebhook,
    editFailure,
  };
};

type RefusalRow = { readonly refusal: RecordRefusal };

describe("the authorised location a person's arguments write", () => {
  it("writes one record from the arguments, with the why chain the person gave", () => {
    const paths = everyOk({
      entries: [WEBHOOK_FILE, RECORDS_FILE, UNRELATED_RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [webhookFile, recordsFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({ webhookFile, recordsFile, unrelatedRecordsFile });

    const authorising = authorisingOf({
      request: authorisation.request,
      documents: [],
      catalogue: REPORT_CATALOGUE,
      recordsReader: READER_REFUSING_NOTHING,
      recordsEditor: authorisation.editorWritingWebhook,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: { judged: "accepted", edit: { write: [authorisation.webhookDocument], remove: [] } },
    });
  });

  it("hands the editor the arguments as one entry for the symptom's authorised-locations file", () => {
    const paths = everyOk({
      entries: [RECORDS_FILE, WEBHOOK_FILE, UNRELATED_RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFile, webhookFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({ webhookFile, recordsFile, unrelatedRecordsFile });

    const recordsEditor = editorAdding({
      added: { outcome: "ok", value: [authorisation.webhookDocument] },
      place: authorisation.addedPlace,
    });
    authorisingOf({
      request: authorisation.request,
      documents: [],
      catalogue: REPORT_CATALOGUE,
      recordsReader: READER_REFUSING_NOTHING,
      recordsEditor,
    });
    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith({
      documents: [],
      additions: [{ file: recordsFile, entry: WEBHOOK_ENTRY }],
    });
  });

  it("files a record that names one check under its symptom, and keeps the check in the record", () => {
    const paths = everyOk({
      entries: [RECORDS_FILE, WEBHOOK_FILE, UNRELATED_RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFile, webhookFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({ webhookFile, recordsFile, unrelatedRecordsFile });

    const recordsEditor = editorAdding({
      added: { outcome: "ok", value: [authorisation.webhookDocument] },
      place: authorisation.addedPlace,
    });
    authorisingOf({
      request: {
        ...authorisation.request,
        answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#cast-expressions" },
      },
      documents: [],
      catalogue: REPORT_CATALOGUE,
      recordsReader: READER_REFUSING_NOTHING,
      recordsEditor,
    });
    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith({
      documents: [],
      additions: [
        {
          file: recordsFile,
          entry: { ...WEBHOOK_ENTRY, answers: "claimed-type#cast-expressions" },
        },
      ],
    });
  });

  it("hands the editor the outside party a symptom that binds one is authorised for", () => {
    const outsideImportPastABoundaryJson = createRepoPath(
      "hone-records/authorised-locations/outside-import-past-a-boundary.json",
    );
    assert(outsideImportPastABoundaryJson.outcome === "ok");
    const paths = everyOk({
      entries: [WEBHOOK_FILE, RECORDS_FILE, UNRELATED_RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [webhookFile, recordsFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({ webhookFile, recordsFile, unrelatedRecordsFile });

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
      added: { outcome: "ok", value: [authorisation.webhookDocument] },
      place: authorisation.addedPlace,
    });
    authorisingOf({
      request: {
        ...authorisation.request,
        answers: {
          ruleSet: TOOL_RULE_SET,
          name: "outside-import-past-a-boundary#import-or-require",
        },
        outsideParty: "stripe",
      },
      documents: [],
      catalogue: { ...REPORT_CATALOGUE, symptoms: [CLAIMED_TYPE, outsideImport] },
      recordsReader: READER_REFUSING_NOTHING,
      recordsEditor,
    });
    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith({
      documents: [],
      additions: [
        {
          file: outsideImportPastABoundaryJson.value,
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
    const paths = everyOk({
      entries: [
        "hone-records/authorised-locations/claimed-type.json",
        WEBHOOK_FILE,
        UNRELATED_RECORDS_FILE,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [claimedTypeJson, webhookFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({
      webhookFile,
      recordsFile: claimedTypeJson,
      unrelatedRecordsFile,
    });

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
      added: { outcome: "ok", value: [authorisation.webhookDocument] },
      place: authorisation.addedPlace,
    });

    authorisingOf({
      request: { ...authorisation.request, targetType: "ReadonlyArray<RowShape>" },
      documents: [],
      catalogue: { ...REPORT_CATALOGUE, symptoms: [castSite] },
      recordsReader: READER_REFUSING_NOTHING,
      recordsEditor,
    });

    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith({
      documents: [],
      additions: [
        {
          file: claimedTypeJson,
          entry: { ...WEBHOOK_ENTRY, targetType: "ReadonlyArray<RowShape>" },
        },
      ],
    });
  });

  it("hands the reader a location naming an outside party as given, and refuses it as the reader does on a symptom that binds none", () => {
    const paths = everyOk({
      entries: [
        "hone-records/authorised-locations/claimed-type.json",
        WEBHOOK_FILE,
        UNRELATED_RECORDS_FILE,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [claimedTypeJson, webhookFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({
      webhookFile,
      recordsFile: claimedTypeJson,
      unrelatedRecordsFile,
    });

    const recordsEditor = editorAdding({
      added: { outcome: "ok", value: [authorisation.webhookDocument] },
      place: authorisation.addedPlace,
    });
    const refusal: RecordRefusal = {
      kind: "specific-not-bound",
      symptom: "claimed-type",
      specific: "outside-party",
    };

    const authorising = authorisingOf({
      request: {
        ...authorisation.request,
        answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#cast-expressions" },
        outsideParty: "stripe",
      },
      documents: [],
      catalogue: REPORT_CATALOGUE,
      recordsReader: readerRefusing([{ place: authorisation.addedPlace, refusals: [refusal] }]),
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
                  file: claimedTypeJson,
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
    const paths = everyOk({
      entries: [
        "hone-records/authorised-locations/loop-keyword.json",
        WEBHOOK_FILE,
        RECORDS_FILE,
        UNRELATED_RECORDS_FILE,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [loopKeywordJson, webhookFile, recordsFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({ webhookFile, recordsFile, unrelatedRecordsFile });

    const loopKeyword: Symptom = {
      ...CLAIMED_TYPE,
      name: "loop-keyword",
      title: "Loop keyword",
      correctUses: [],
    };
    const recordsEditor = editorAdding({
      added: { outcome: "ok", value: [authorisation.webhookDocument] },
      place: authorisation.addedPlace,
    });
    const refusal: RecordRefusal = { kind: "no-authorised-correct-use", symptom: "loop-keyword" };

    const authorising = authorisingOf({
      request: {
        ...authorisation.request,
        answers: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      },
      documents: [],
      catalogue: { ...REPORT_CATALOGUE, symptoms: [CLAIMED_TYPE, loopKeyword] },
      recordsReader: readerRefusing([{ place: authorisation.addedPlace, refusals: [refusal] }]),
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
                  file: loopKeywordJson,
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
    const paths = everyOk({
      entries: [WEBHOOK_FILE, RECORDS_FILE, UNRELATED_RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [webhookFile, recordsFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({ webhookFile, recordsFile, unrelatedRecordsFile });

    const authorising = authorisingOf({
      request: authorisation.request,
      documents: [],
      catalogue: REPORT_CATALOGUE,
      recordsReader: readerRefusing([{ place: authorisation.addedPlace, refusals: [refusal] }]),
      recordsEditor: authorisation.editorWritingWebhook,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: { judged: "refused", refusals: [refusal] },
    });
  });

  it("files a team's record in its rule set's authorised-locations folder, its address kept bare in the entry", () => {
    const paths = everyOk({
      entries: [WEBHOOK_FILE, RECORDS_FILE, UNRELATED_RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [webhookFile, recordsFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({ webhookFile, recordsFile, unrelatedRecordsFile });

    const recordsEditor = editorAdding({
      added: { outcome: "ok", value: [authorisation.webhookDocument] },
      place: authorisation.addedPlace,
    });
    authorisingOf({
      request: {
        ...authorisation.request,
        answers: { ruleSet: { name: ruleSetNameOf("acme") }, name: "claimed-type" },
      },
      documents: [],
      catalogue: REPORT_CATALOGUE,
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
    const paths = everyOk({
      entries: [OTHER_FILE, WEBHOOK_FILE, RECORDS_FILE, UNRELATED_RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [otherFile, webhookFile, recordsFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({ webhookFile, recordsFile, unrelatedRecordsFile });

    const recordsReader = readerRefusing([]);
    const recordsEditor = editorAdding({
      added: { outcome: "ok", value: [authorisation.bothDocument] },
      place: authorisation.otherPlace,
    });
    const authorised = authorisingOf({
      request: { ...authorisation.request, file: otherFile },
      documents: [authorisation.webhookDocument, authorisation.unrelatedDocument],
      catalogue: REPORT_CATALOGUE,
      recordsReader,
      recordsEditor,
    });
    expect(authorised).toEqual({
      outcome: "ok",
      value: { judged: "accepted", edit: { write: [authorisation.bothDocument], remove: [] } },
    });
    expect(recordsReader.recordsReadingOf).toHaveBeenCalledWith({
      documents: [authorisation.unrelatedDocument, authorisation.bothDocument],
      catalogue: REPORT_CATALOGUE,
      base: { measured: "no", base: { state: "not-given" } },
    });
  });

  it("writes nothing for a record the file already holds, and says where", () => {
    const paths = everyOk({
      entries: [RECORDS_FILE, WEBHOOK_FILE, UNRELATED_RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFile, webhookFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({ webhookFile, recordsFile, unrelatedRecordsFile });

    const authorising = authorisingOf({
      request: authorisation.request,
      documents: [authorisation.webhookDocument],
      catalogue: REPORT_CATALOGUE,
      recordsReader: readerRefusing([
        {
          place: authorisation.otherPlace,
          refusals: [{ kind: "duplicate", of: authorisation.addedPlace }],
        },
      ]),
      recordsEditor: editorAdding({
        added: { outcome: "ok", value: [authorisation.bothDocument] },
        place: authorisation.otherPlace,
      }),
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: { judged: "already-held", heldIn: recordsFile },
    });
  });

  it("accepts the added record when the reading refuses only a record at another place", () => {
    const paths = everyOk({
      entries: [WEBHOOK_FILE, RECORDS_FILE, UNRELATED_RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [webhookFile, recordsFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({ webhookFile, recordsFile, unrelatedRecordsFile });

    const authorising = authorisingOf({
      request: authorisation.request,
      documents: [],
      catalogue: REPORT_CATALOGUE,
      recordsReader: readerRefusing([
        {
          place: authorisation.otherPlace,
          refusals: [{ kind: "unknown-symptom", symptom: "no-such-symptom" }],
        },
      ]),
      recordsEditor: authorisation.editorWritingWebhook,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: { judged: "accepted", edit: { write: [authorisation.webhookDocument], remove: [] } },
    });
  });

  it("refuses a why chain the reading refuses at the added record's place, and writes nothing", () => {
    const paths = everyOk({
      entries: [WEBHOOK_FILE, RECORDS_FILE, UNRELATED_RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [webhookFile, recordsFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({ webhookFile, recordsFile, unrelatedRecordsFile });

    const authorising = authorisingOf({
      request: { ...authorisation.request, rootCause: "no" },
      documents: [],
      catalogue: REPORT_CATALOGUE,
      recordsReader: readerRefusing([
        {
          place: authorisation.addedPlace,
          refusals: [{ kind: "form-refused", issues: SHORT_ROOT_CAUSE_ISSUES }],
        },
      ]),
      recordsEditor: authorisation.editorWritingWebhook,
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
    const paths = everyOk({
      entries: [WEBHOOK_FILE, RECORDS_FILE, UNRELATED_RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [webhookFile, recordsFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({ webhookFile, recordsFile, unrelatedRecordsFile });

    const authorising = authorisingOf({
      request: authorisation.request,
      documents: [],
      catalogue: REPORT_CATALOGUE,
      recordsReader: readerRefusing([
        {
          place: authorisation.addedPlace,
          refusals: [
            { kind: "duplicate", of: authorisation.otherPlace },
            { kind: "form-refused", issues: SHORT_ROOT_CAUSE_ISSUES },
          ],
        },
      ]),
      recordsEditor: authorisation.editorWritingWebhook,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: {
        judged: "refused",
        refusals: [
          { kind: "duplicate", of: authorisation.otherPlace },
          { kind: "form-refused", issues: SHORT_ROOT_CAUSE_ISSUES },
        ],
      },
    });
  });

  it("refuses a symptom the reading does not find in the catalogue", () => {
    const paths = everyOk({
      entries: [WEBHOOK_FILE, RECORDS_FILE, UNRELATED_RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [webhookFile, recordsFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({ webhookFile, recordsFile, unrelatedRecordsFile });

    const authorising = authorisingOf({
      request: {
        ...authorisation.request,
        answers: { ruleSet: TOOL_RULE_SET, name: "no-such-symptom" },
      },
      documents: [],
      catalogue: REPORT_CATALOGUE,
      recordsReader: readerRefusing([
        {
          place: authorisation.addedPlace,
          refusals: [{ kind: "unknown-symptom", symptom: "no-such-symptom" }],
        },
      ]),
      recordsEditor: authorisation.editorWritingWebhook,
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
    const paths = everyOk({
      entries: [
        "hone-records/authorised-locations",
        WEBHOOK_FILE,
        RECORDS_FILE,
        UNRELATED_RECORDS_FILE,
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [authorisedLocations, webhookFile, recordsFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({ webhookFile, recordsFile, unrelatedRecordsFile });

    const recordsEditor = editorAdding({
      added: { outcome: "ok", value: [authorisation.webhookDocument] },
      place: authorisation.addedPlace,
    });

    const authorising = authorisingOf({
      request: {
        ...authorisation.request,
        answers: { ruleSet: TOOL_RULE_SET, name: "Not A Name" },
      },
      documents: [],
      catalogue: REPORT_CATALOGUE,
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
            folder: authorisedLocations,
            name: "Not A Name",
          },
        ],
      },
    });
    expect(recordsEditor.documentsWithAdded).not.toHaveBeenCalled();
  });

  it("fails, rather than rewrite, when a records file it would add to is not a records document", () => {
    const paths = everyOk({
      entries: [RECORDS_FILE, WEBHOOK_FILE, UNRELATED_RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFile, webhookFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({ webhookFile, recordsFile, unrelatedRecordsFile });

    const authorising = authorisingOf({
      request: authorisation.request,
      documents: [{ file: recordsFile, document: { records: [] } }],
      catalogue: REPORT_CATALOGUE,
      recordsReader: READER_REFUSING_NOTHING,
      recordsEditor: editorAdding({
        added: { outcome: "failed", error: authorisation.editFailure },
        place: authorisation.addedPlace,
      }),
    });

    expect(authorising).toEqual({ outcome: "failed", error: authorisation.editFailure });
  });

  it("fails with the reading's refusals when the documents it would write cannot be read as records", () => {
    const paths = everyOk({
      entries: [WEBHOOK_FILE, RECORDS_FILE, UNRELATED_RECORDS_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [webhookFile, recordsFile, unrelatedRecordsFile] = paths.value;

    const authorisation = createAuthorisation({ webhookFile, recordsFile, unrelatedRecordsFile });

    const authorising = authorisingOf({
      request: authorisation.request,
      documents: [],
      catalogue: REPORT_CATALOGUE,
      recordsReader: {
        recordsReadingOf: vi
          .fn<RecordsReader["recordsReadingOf"]>()
          .mockReturnValue({ outcome: "failed", error: authorisation.notARecordsDocument }),
      },
      recordsEditor: authorisation.editorWritingWebhook,
    });

    expect(authorising).toEqual({
      outcome: "failed",
      error: { kind: "records-documents", refusals: authorisation.notARecordsDocument },
    });
  });
});
