import { assert, describe, expect, it, vi } from "vitest";

import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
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
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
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
} satisfies Check;

const REPORT_CATALOGUE: SymptomCatalogue = {
  principles: [{ ruleSet: TOOL_RULE_SET, name: "one-place-decides", title: "One place decides" }],
  rules: [DECLARED_NOT_ASSERTED],
  cases: [CLAIMED_TYPE.mayIndicate[0].case],
  recipes: [],
  recordKinds: [AUTHORISED_LOCATION, DEBT],
  symptoms: [CLAIMED_TYPE],
  reviewOnlyChecks: [],
  checks: [CAST_CHECK],
  namedBans: [],
};

const WEBHOOK_PATHS = [
  "hone-records",
  "src/adapters/stripe-webhook.ts",
  "hone-records/authorised-locations/claimed-type.json",
] as const;

const REQUEST = {
  answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  case: "gives-a-value-its-type",
  owes: "declared-not-asserted",
  whys: CAUSAL_WHY_CHAIN.whys,
  rootCause: CAUSAL_WHY_CHAIN.rootCause,
  rootEvidence: CAUSAL_WHY_CHAIN.rootEvidence,
  readback: CAUSAL_WHY_CHAIN.readback,
  owner: CAUSAL_WHY_CHAIN.owner,
} satisfies Omit<AuthoriseRequest, "file">;

const WEBHOOK_ENTRY = {
  answers: "claimed-type",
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

const UNMEASURED = {
  notes: [],
  base: { measured: "no", base: { state: "not-given" } },
} as const;

const createDocument = (request: {
  readonly file: RepoPath;
  readonly records: readonly unknown[];
}): RecordsDocument => ({
  file: request.file,
  document: { version: 2, records: request.records },
});

const createNotARecordsDocument = (request: {
  readonly file: RepoPath;
}): readonly RecordsDocumentRefusal[] => [{ kind: "not-a-records-file", file: request.file }];

type RefusalRow = { readonly refusal: RecordRefusal };

describe("the authorised location a person's arguments write", () => {
  it("writes one record from the arguments, with the why chain the person gave", () => {
    const paths = everyOk({ entries: WEBHOOK_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile] = paths.value;
    const webhookDocument = createDocument({
      file: recordsFile,
      records: [{ ...WEBHOOK_ENTRY, file: webhook }],
    });
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [webhookDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: recordsFile, index: 0 }),
    };

    const authorising = createAuthorising({
      recordsFolder,
      request: { ...REQUEST, file: webhook },
      documents: [],
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
      }),
      recordsReader: {
        recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
          outcome: "ok",
          value: { ...UNMEASURED, records: [], refused: [] },
        }),
      },
      recordsEditor,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: { judged: "accepted", edit: { write: [webhookDocument], remove: [] } },
    });
  });

  it("hands the editor the arguments as one entry for the symptom's authorised-locations file", () => {
    const paths = everyOk({ entries: WEBHOOK_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile] = paths.value;
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>().mockReturnValue({
        outcome: "ok",
        value: [
          createDocument({ file: recordsFile, records: [{ ...WEBHOOK_ENTRY, file: webhook }] }),
        ],
      }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: recordsFile, index: 0 }),
    };

    createAuthorising({
      recordsFolder,
      request: { ...REQUEST, file: webhook },
      documents: [],
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
      }),
      recordsReader: {
        recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
          outcome: "ok",
          value: { ...UNMEASURED, records: [], refused: [] },
        }),
      },
      recordsEditor,
    });

    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith({
      documents: [],
      additions: [{ file: recordsFile, entry: { ...WEBHOOK_ENTRY, file: webhook } }],
    });
  });

  it("files a record that names one check under its symptom, and keeps the check in the record", () => {
    const paths = everyOk({ entries: WEBHOOK_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile] = paths.value;
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>().mockReturnValue({
        outcome: "ok",
        value: [
          createDocument({ file: recordsFile, records: [{ ...WEBHOOK_ENTRY, file: webhook }] }),
        ],
      }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: recordsFile, index: 0 }),
    };

    createAuthorising({
      recordsFolder,
      request: {
        ...REQUEST,
        file: webhook,
        answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#cast-expressions" },
      },
      documents: [],
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
      }),
      recordsReader: {
        recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
          outcome: "ok",
          value: { ...UNMEASURED, records: [], refused: [] },
        }),
      },
      recordsEditor,
    });

    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith({
      documents: [],
      additions: [
        {
          file: recordsFile,
          entry: { ...WEBHOOK_ENTRY, file: webhook, answers: "claimed-type#cast-expressions" },
        },
      ],
    });
  });

  it("hands the editor the outside party a symptom that binds one is authorised for", () => {
    const outside = "hone-records/authorised-locations/outside-import-past-a-boundary.json";
    const paths = everyOk({
      entries: [...WEBHOOK_PATHS, outside] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile, outsideFile] = paths.value;
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: recordsFile, index: 0 }),
    };

    const outsideImport: Symptom = {
      ...CLAIMED_TYPE,
      name: "outside-import-past-a-boundary",
      title: "Outside import past a boundary",
      correctUses: [
        { situation: "its adapter", kind: AUTHORISED_LOCATION, binds: ["outside-party"] },
      ],
    };
    const catalogue = { ...REPORT_CATALOGUE, symptoms: [CLAIMED_TYPE, outsideImport] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    createAuthorising({
      recordsFolder,
      request: {
        ...REQUEST,
        file: webhook,
        answers: {
          ruleSet: TOOL_RULE_SET,
          name: "outside-import-past-a-boundary#import-or-require",
        },
        outsideParty: "stripe",
      },
      documents: [],
      content,
      recordsReader: {
        recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
          outcome: "ok",
          value: { ...UNMEASURED, records: [], refused: [] },
        }),
      },
      recordsEditor,
    });

    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith({
      documents: [],
      additions: [
        {
          file: outsideFile,
          entry: {
            ...WEBHOOK_ENTRY,
            file: webhook,
            answers: "outside-import-past-a-boundary#import-or-require",
            outsideParty: "stripe",
          },
        },
      ],
    });
  });

  it("hands the editor the target type a symptom that binds one is authorised for", () => {
    const paths = everyOk({ entries: WEBHOOK_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile] = paths.value;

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
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>().mockReturnValue({
        outcome: "ok",
        value: [
          createDocument({ file: recordsFile, records: [{ ...WEBHOOK_ENTRY, file: webhook }] }),
        ],
      }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: recordsFile, index: 0 }),
    };

    const catalogue = { ...REPORT_CATALOGUE, symptoms: [castSite] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    createAuthorising({
      recordsFolder,
      request: { ...REQUEST, file: webhook, targetType: "ReadonlyArray<RowShape>" },
      documents: [],
      content,
      recordsReader: {
        recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
          outcome: "ok",
          value: { ...UNMEASURED, records: [], refused: [] },
        }),
      },
      recordsEditor,
    });

    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith({
      documents: [],
      additions: [
        {
          file: recordsFile,
          entry: { ...WEBHOOK_ENTRY, file: webhook, targetType: "ReadonlyArray<RowShape>" },
        },
      ],
    });
  });

  it("hands the reader a location naming an outside party as given, and refuses it as the reader does on a symptom that binds none", () => {
    const paths = everyOk({ entries: WEBHOOK_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile] = paths.value;
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>().mockReturnValue({
        outcome: "ok",
        value: [
          createDocument({ file: recordsFile, records: [{ ...WEBHOOK_ENTRY, file: webhook }] }),
        ],
      }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: recordsFile, index: 0 }),
    };
    const refusal: RecordRefusal = {
      kind: "specific-not-bound",
      symptom: "claimed-type",
      specific: "outside-party",
    };
    const refused = [{ place: { file: recordsFile, index: 0 }, refusals: [refusal] }];

    const authorising = createAuthorising({
      recordsFolder,
      request: {
        ...REQUEST,
        file: webhook,
        answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type#cast-expressions" },
        outsideParty: "stripe",
      },
      documents: [],
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
      }),
      recordsReader: {
        recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
          outcome: "ok",
          value: { ...UNMEASURED, records: [], refused },
        }),
      },
      recordsEditor,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: { judged: "refused", refusals: [refusal] },
    });
    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledExactlyOnceWith({
      documents: [],
      additions: [
        {
          file: recordsFile,
          entry: {
            ...WEBHOOK_ENTRY,
            file: webhook,
            answers: "claimed-type#cast-expressions",
            outsideParty: "stripe",
          },
        },
      ],
    });
  });

  it("hands the reader a location on a symptom with no authorised-location correct use, and refuses it as the reader does", () => {
    const paths = everyOk({
      entries: [...WEBHOOK_PATHS, "hone-records/authorised-locations/loop-keyword.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile, loopFile] = paths.value;
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>().mockReturnValue({
        outcome: "ok",
        value: [
          createDocument({ file: recordsFile, records: [{ ...WEBHOOK_ENTRY, file: webhook }] }),
        ],
      }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: recordsFile, index: 0 }),
    };
    const refusal: RecordRefusal = { kind: "no-authorised-correct-use", symptom: "loop-keyword" };
    const refused = [{ place: { file: recordsFile, index: 0 }, refusals: [refusal] }];

    const loopKeyword: Symptom = {
      ...CLAIMED_TYPE,
      name: "loop-keyword",
      title: "Loop keyword",
      correctUses: [],
    };
    const catalogue = { ...REPORT_CATALOGUE, symptoms: [CLAIMED_TYPE, loopKeyword] };
    const content = createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] });

    const authorising = createAuthorising({
      recordsFolder,
      request: {
        ...REQUEST,
        file: webhook,
        answers: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      },
      documents: [],
      content,
      recordsReader: {
        recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
          outcome: "ok",
          value: { ...UNMEASURED, records: [], refused },
        }),
      },
      recordsEditor,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: { judged: "refused", refusals: [refusal] },
    });
    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledExactlyOnceWith({
      documents: [],
      additions: [
        {
          file: loopFile,
          entry: { ...WEBHOOK_ENTRY, file: webhook, answers: "loop-keyword" },
        },
      ],
    });
  });

  it.each<RefusalRow>([
    { refusal: { kind: "no-check-named", symptom: "claimed-type" } },
    { refusal: { kind: "scheme-party-stated", outsideParty: "node:" } },
    { refusal: { kind: "no-authorised-correct-use", symptom: "claimed-type" } },
  ])("refuses what the reading refuses as $refusal.kind, and writes nothing", ({ refusal }) => {
    const paths = everyOk({ entries: WEBHOOK_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile] = paths.value;
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>().mockReturnValue({
        outcome: "ok",
        value: [
          createDocument({ file: recordsFile, records: [{ ...WEBHOOK_ENTRY, file: webhook }] }),
        ],
      }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: recordsFile, index: 0 }),
    };
    const addedPlace: RecordPlace = { file: recordsFile, index: 0 };

    const authorising = createAuthorising({
      recordsFolder,
      request: { ...REQUEST, file: webhook },
      documents: [],
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
      }),
      recordsReader: {
        recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
          outcome: "ok",
          value: {
            ...UNMEASURED,
            records: [],
            refused: [{ place: addedPlace, refusals: [refusal] }],
          },
        }),
      },
      recordsEditor,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: { judged: "refused", refusals: [refusal] },
    });
  });

  it("files a team's record in its rule set's authorised-locations folder, its address kept bare in the entry", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const paths = everyOk({ entries: WEBHOOK_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile] = paths.value;
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>().mockReturnValue({
        outcome: "ok",
        value: [
          createDocument({ file: recordsFile, records: [{ ...WEBHOOK_ENTRY, file: webhook }] }),
        ],
      }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: recordsFile, index: 0 }),
    };

    createAuthorising({
      recordsFolder,
      request: {
        ...REQUEST,
        file: webhook,
        answers: { ruleSet: { name: acme.value }, name: "claimed-type" },
      },
      documents: [],
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
      }),
      recordsReader: {
        recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
          outcome: "ok",
          value: { ...UNMEASURED, records: [], refused: [] },
        }),
      },
      recordsEditor,
    });

    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith({
      documents: [],
      additions: [
        {
          file: "hone-records/acme/authorised-locations/claimed-type.json",
          entry: { ...WEBHOOK_ENTRY, file: webhook },
        },
      ],
    });
  });

  it("adds to the records the file already holds, reading the other files beside the file it rewrote", () => {
    const paths = everyOk({
      entries: [
        ...WEBHOOK_PATHS,
        "src/adapters/other-webhook.ts",
        "hone-records/debt/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile, other, unrelated] = paths.value;
    const webhookEntry = { ...WEBHOOK_ENTRY, file: webhook };
    const webhookDocument = createDocument({ file: recordsFile, records: [webhookEntry] });
    const bothDocument = createDocument({
      file: recordsFile,
      records: [webhookEntry, { ...WEBHOOK_ENTRY, file: other }],
    });
    const unrelatedDocument = createDocument({ file: unrelated, records: [] });
    const otherPlace: RecordPlace = { file: recordsFile, index: 1 };
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
    });
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
        outcome: "ok",
        value: { ...UNMEASURED, records: [], refused: [] },
      }),
    };
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [bothDocument] }),
      placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>().mockReturnValue(otherPlace),
    };

    const authorised = createAuthorising({
      recordsFolder,
      request: { ...REQUEST, file: other },
      documents: [webhookDocument, unrelatedDocument],
      content,
      recordsReader,
      recordsEditor,
    });

    expect(authorised).toEqual({
      outcome: "ok",
      value: { judged: "accepted", edit: { write: [bothDocument], remove: [] } },
    });
    expect(recordsReader.recordsReadingOf).toHaveBeenCalledWith({
      documents: [unrelatedDocument, bothDocument],
      content,
      base: { measured: "no", base: { state: "not-given" } },
    });
  });

  it("writes nothing for a record the file already holds, and says where", () => {
    const paths = everyOk({
      entries: [...WEBHOOK_PATHS, "src/adapters/other-webhook.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile, other] = paths.value;
    const webhookEntry = { ...WEBHOOK_ENTRY, file: webhook };
    const webhookDocument = createDocument({ file: recordsFile, records: [webhookEntry] });
    const bothDocument = createDocument({
      file: recordsFile,
      records: [webhookEntry, { ...WEBHOOK_ENTRY, file: other }],
    });
    const addedPlace: RecordPlace = { file: recordsFile, index: 0 };
    const otherPlace: RecordPlace = { file: recordsFile, index: 1 };

    const authorising = createAuthorising({
      recordsFolder,
      request: { ...REQUEST, file: webhook },
      documents: [webhookDocument],
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
      }),
      recordsReader: {
        recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
          outcome: "ok",
          value: {
            records: [],
            refused: [{ place: otherPlace, refusals: [{ kind: "duplicate", of: addedPlace }] }],
            ...UNMEASURED,
          },
        }),
      },
      recordsEditor: {
        documentsWithAdded: vi
          .fn<RecordsEditor["documentsWithAdded"]>()
          .mockReturnValue({ outcome: "ok", value: [bothDocument] }),
        placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>().mockReturnValue(otherPlace),
      },
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: {
        judged: "already-held",
        heldIn: "hone-records/authorised-locations/claimed-type.json",
      },
    });
  });

  it("accepts the added record when the reading refuses only a record at another place", () => {
    const paths = everyOk({ entries: WEBHOOK_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile] = paths.value;
    const addedPlace: RecordPlace = { file: recordsFile, index: 0 };
    const otherPlace: RecordPlace = { file: recordsFile, index: 1 };
    const webhookDocument = createDocument({
      file: recordsFile,
      records: [{ ...WEBHOOK_ENTRY, file: webhook }],
    });
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [webhookDocument] }),
      placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>().mockReturnValue(addedPlace),
    };

    const authorising = createAuthorising({
      recordsFolder,
      request: { ...REQUEST, file: webhook },
      documents: [],
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
      }),
      recordsReader: {
        recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
          outcome: "ok",
          value: {
            records: [],
            refused: [
              {
                place: otherPlace,
                refusals: [{ kind: "unknown-symptom", symptom: "no-such-symptom" }],
              },
            ],
            ...UNMEASURED,
          },
        }),
      },
      recordsEditor,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: {
        judged: "accepted",
        edit: {
          write: [webhookDocument],
          remove: [],
        },
      },
    });
  });

  it("refuses a why chain the reading refuses at the added record's place, and writes nothing", () => {
    const paths = everyOk({ entries: WEBHOOK_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile] = paths.value;
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>().mockReturnValue({
        outcome: "ok",
        value: [
          createDocument({ file: recordsFile, records: [{ ...WEBHOOK_ENTRY, file: webhook }] }),
        ],
      }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: recordsFile, index: 0 }),
    };
    const addedPlace: RecordPlace = { file: recordsFile, index: 0 };

    const authorising = createAuthorising({
      recordsFolder,
      request: { ...REQUEST, file: webhook, rootCause: "no" },
      documents: [],
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
      }),
      recordsReader: {
        recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
          outcome: "ok",
          value: {
            records: [],
            refused: [
              {
                place: addedPlace,
                refusals: [{ kind: "form-refused", faults: [{ kind: "root-cause-missing" }] }],
              },
            ],
            ...UNMEASURED,
          },
        }),
      },
      recordsEditor,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: {
        judged: "refused",
        refusals: [{ kind: "form-refused", faults: [{ kind: "root-cause-missing" }] }],
      },
    });
  });

  it("refuses with every refusal at the added record's place, a duplicate among them included", () => {
    const paths = everyOk({ entries: WEBHOOK_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile] = paths.value;
    const otherPlace: RecordPlace = { file: recordsFile, index: 1 };
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>().mockReturnValue({
        outcome: "ok",
        value: [
          createDocument({ file: recordsFile, records: [{ ...WEBHOOK_ENTRY, file: webhook }] }),
        ],
      }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: recordsFile, index: 0 }),
    };
    const addedPlace: RecordPlace = { file: recordsFile, index: 0 };

    const authorising = createAuthorising({
      recordsFolder,
      request: { ...REQUEST, file: webhook },
      documents: [],
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
      }),
      recordsReader: {
        recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
          outcome: "ok",
          value: {
            records: [],
            refused: [
              {
                place: addedPlace,
                refusals: [
                  { kind: "duplicate", of: otherPlace },
                  { kind: "form-refused", faults: [{ kind: "root-cause-missing" }] },
                ],
              },
            ],
            ...UNMEASURED,
          },
        }),
      },
      recordsEditor,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: {
        judged: "refused",
        refusals: [
          { kind: "duplicate", of: otherPlace },
          { kind: "form-refused", faults: [{ kind: "root-cause-missing" }] },
        ],
      },
    });
  });

  it("refuses a symptom the reading does not find in the catalogue", () => {
    const paths = everyOk({ entries: WEBHOOK_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile] = paths.value;
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>().mockReturnValue({
        outcome: "ok",
        value: [
          createDocument({ file: recordsFile, records: [{ ...WEBHOOK_ENTRY, file: webhook }] }),
        ],
      }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: recordsFile, index: 0 }),
    };
    const addedPlace: RecordPlace = { file: recordsFile, index: 0 };

    const authorising = createAuthorising({
      recordsFolder,
      request: {
        ...REQUEST,
        file: webhook,
        answers: { ruleSet: TOOL_RULE_SET, name: "no-such-symptom" },
      },
      documents: [],
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
      }),
      recordsReader: {
        recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
          outcome: "ok",
          value: {
            records: [],
            refused: [
              {
                place: addedPlace,
                refusals: [{ kind: "unknown-symptom", symptom: "no-such-symptom" }],
              },
            ],
            ...UNMEASURED,
          },
        }),
      },
      recordsEditor,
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
    const paths = everyOk({ entries: WEBHOOK_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile] = paths.value;

    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>().mockReturnValue({
        outcome: "ok",
        value: [
          createDocument({ file: recordsFile, records: [{ ...WEBHOOK_ENTRY, file: webhook }] }),
        ],
      }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: recordsFile, index: 0 }),
    };

    const authorising = createAuthorising({
      recordsFolder,
      request: {
        ...REQUEST,
        file: webhook,
        answers: { ruleSet: TOOL_RULE_SET, name: "Not A Name" },
      },
      documents: [],
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
      }),
      recordsReader: {
        recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
          outcome: "ok",
          value: { ...UNMEASURED, records: [], refused: [] },
        }),
      },
      recordsEditor,
    });

    expect(authorising).toEqual({
      outcome: "ok",
      value: {
        judged: "refused",
        refusals: [
          {
            kind: "not-a-records-name",
            folder: "hone-records/authorised-locations",
            name: "Not A Name",
          },
        ],
      },
    });
    expect(recordsEditor.documentsWithAdded).not.toHaveBeenCalled();
  });

  it("fails, rather than rewrite, when a records file it would add to is not a records document", () => {
    const paths = everyOk({ entries: WEBHOOK_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile] = paths.value;
    const addedPlace: RecordPlace = { file: recordsFile, index: 0 };
    const editFailure: RecordsEditFailure = {
      kind: "records-documents",
      refusals: createNotARecordsDocument({ file: recordsFile }),
    };

    const authorising = createAuthorising({
      recordsFolder,
      request: { ...REQUEST, file: webhook },
      documents: [{ file: recordsFile, document: { records: [] } }],
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
      }),
      recordsReader: {
        recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
          outcome: "ok",
          value: { ...UNMEASURED, records: [], refused: [] },
        }),
      },
      recordsEditor: {
        documentsWithAdded: vi
          .fn<RecordsEditor["documentsWithAdded"]>()
          .mockReturnValue({ outcome: "failed", error: editFailure }),
        placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>().mockReturnValue(addedPlace),
      },
    });

    expect(authorising).toEqual({ outcome: "failed", error: editFailure });
  });

  it("fails with the reading's refusals when the documents it would write cannot be read as records", () => {
    const paths = everyOk({ entries: WEBHOOK_PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [recordsFolder, webhook, recordsFile] = paths.value;
    const notARecordsDocument = createNotARecordsDocument({ file: recordsFile });
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>().mockReturnValue({
        outcome: "ok",
        value: [
          createDocument({ file: recordsFile, records: [{ ...WEBHOOK_ENTRY, file: webhook }] }),
        ],
      }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: recordsFile, index: 0 }),
    };

    const authorising = createAuthorising({
      recordsFolder,
      request: { ...REQUEST, file: webhook },
      documents: [],
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
      }),
      recordsReader: {
        recordsReadingOf: vi
          .fn<RecordsReader["recordsReadingOf"]>()
          .mockReturnValue({ outcome: "failed", error: notARecordsDocument }),
      },
      recordsEditor,
    });

    expect(authorising).toEqual({
      outcome: "failed",
      error: { kind: "records-documents", refusals: notARecordsDocument },
    });
  });
});
