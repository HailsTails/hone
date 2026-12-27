import { assert, describe, expect, it, vi } from "vitest";

import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
import type {
  SymptomAddress,
  SymptomCatalogue,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type {
  AuthorisedLocation,
  Debt,
  RecordRefusal,
  RefusedRecord,
  StatedHolding,
  StatedIdentity,
} from "../../domain/records/hone-records/hone-record.ts";
import type {
  RecordsDocument,
  RecordsEntry,
} from "../../domain/records/hone-records/records-edit.ts";
import type { WhyChain } from "../../domain/records/why-chain.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { areRepoPaths } from "../../domain/repository/repo-paths.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/rule-set-facts.ts";
import type { AuthoriseRequest } from "../ports/authorising.ts";
import type { HeldRecords, RecordsEditFailure } from "../ports/records/records-source.ts";
import type { ReadRecords } from "./addition-judgement.ts";
import { createEvidenceRepointing } from "./evidence-repointing.ts";

const CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [],
  reviewOnlyChecks: [],
  checks: [],
  namedBans: [],
};

const CONTENT = createRuleContent({
  catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: CATALOGUE }],
});

const FILE = "hone-records/authorised-locations/claimed-type.json";

const WEBHOOK = "src/adapters/webhook.ts";

const PATHS = { file: FILE, webhook: WEBHOOK, recordsFolder: "hone-records" } as const;

const CLAIMED_TYPE: SymptomAddress = { ruleSet: TOOL_RULE_SET, name: "claimed-type" };

const WHY_CHAIN: WhyChain = {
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
};

const HOLDING: StatedHolding = {
  binding: {},
  held: "stated",
  owing: {
    matches: "the-catalogue",
    case: { ruleSet: "hone", name: "gives-a-value-its-type" },
    owes: { kind: "rule", ruleSet: "hone", name: "declared-not-asserted" },
  },
  whyChain: WHY_CHAIN,
};

const LOCATION = {
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: { name: "cast-expressions", symptom: CLAIMED_TYPE } },
  holding: HOLDING,
} satisfies Omit<AuthorisedLocation, "file">;

const REPOINTED_CHAIN: WhyChain = {
  ...WHY_CHAIN,
  rootEvidence: "`git grep root` shows src/root.ts:12",
};

const REPOINTED_HOLDING: StatedHolding = { ...HOLDING, whyChain: REPOINTED_CHAIN };

const REQUEST = {
  answers: CLAIMED_TYPE,
  case: "gives-a-value-its-type",
  owes: "declared-not-asserted",
  ...REPOINTED_CHAIN,
} satisfies Omit<AuthoriseRequest, "file">;

const STATED: StatedIdentity = {
  answers: { reaches: "whole-symptom", symptom: "claimed-type" },
  outsideParty: "zod",
  targetType: "Order",
  flaggedNames: ["first"],
  pattern: "^a",
};

const UNMEASURED = {
  notes: [],
  base: { measured: "no", base: { state: "not-given" } },
} as const;

const createHeldDocument = (file: RepoPath): RecordsDocument => ({
  file,
  entries: [{ kind: "read", place: { file, index: 0 } }],
});

describe("hone authorise --repoint over a held location", () => {
  it("writes the held document with the evidence given when only the evidence differs", () => {
    assert(areRepoPaths(PATHS));
    const { file, webhook, recordsFolder } = PATHS;
    const heldDocument = createHeldDocument(file);
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const repointed = { ...LOCATION, file: webhook, holding: REPOINTED_HOLDING };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi
        .fn<HeldRecords["mapDocumentsToReading"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { ...UNMEASURED, records: [{ place, record: location }], refused: [duplicate] },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: { ...UNMEASURED, records: [{ place, record: repointed }], refused: [] },
        }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      records,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: {
        judged: "repointed",
        edit: {
          write: [{ file, entries: [{ kind: "read", place, evidence: REPOINTED_CHAIN }] }],
          remove: [],
          removed: [],
        },
        place,
      },
    });
  });

  it("replaces the evidence at the held place alone among the held documents", () => {
    assert(areRepoPaths(PATHS));
    const { file, webhook, recordsFolder } = PATHS;
    const otherDocument = createHeldDocument(webhook);
    const heldDocument: RecordsDocument = {
      file,
      entries: [
        { kind: "read", place: { file, index: 0 } },
        { kind: "read", place: { file, index: 1 } },
      ],
    };
    const place = { file, index: 1 };
    const location = { ...LOCATION, file: webhook };
    const repointed = { ...LOCATION, file: webhook, holding: REPOINTED_HOLDING };
    const duplicate: RefusedRecord = {
      place: { file, index: 2 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi
        .fn<HeldRecords["mapDocumentsToReading"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { ...UNMEASURED, records: [{ place, record: location }], refused: [duplicate] },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            ...UNMEASURED,
            records: [{ place: { file, index: 0 }, record: repointed }],
            refused: [],
          },
        }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      records,
      request: { ...REQUEST, file: webhook },
      documents: [otherDocument, heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: {
        judged: "repointed",
        edit: {
          write: [
            {
              file,
              entries: [
                { kind: "read", place: { file, index: 0 } },
                { kind: "read", place, evidence: REPOINTED_CHAIN },
              ],
            },
          ],
          remove: [],
          removed: [],
        },
        place,
      },
    });
  });

  it("reads the location given on its own, so the held one cannot stand in for it", () => {
    assert(areRepoPaths(PATHS));
    const { file, webhook, recordsFolder } = PATHS;
    const heldDocument = createHeldDocument(file);
    const otherDocument = createHeldDocument(webhook);
    const added: RecordsEntry = {
      kind: "added",
      record: {
        kind: "authorised-location",
        answers: "claimed-type",
        file: webhook,
        case: "gives-a-value-its-type",
        owes: "declared-not-asserted",
        whyChain: REPOINTED_CHAIN,
      },
    };
    const addedDocument: RecordsDocument = {
      file,
      entries: [{ kind: "read", place: { file, index: 0 } }, added],
    };
    const aloneDocument: RecordsDocument = { file, entries: [added] };
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const repointed = { ...LOCATION, file: webhook, holding: REPOINTED_HOLDING };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi
        .fn<HeldRecords["mapDocumentsToReading"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { ...UNMEASURED, records: [{ place, record: location }], refused: [duplicate] },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: { ...UNMEASURED, records: [{ place, record: repointed }], refused: [] },
        }),
    };

    createEvidenceRepointing({
      recordsFolder,
      records,
      request: { ...REQUEST, file: webhook },
      documents: [otherDocument, heldDocument],
      content: CONTENT,
    });

    const { calls } = vi.mocked(records.mapDocumentsToReading).mock;

    expect(calls).toEqual([
      [{ documents: [otherDocument, addedDocument], content: CONTENT, base: UNMEASURED.base }],
      [{ documents: [aloneDocument], content: CONTENT, base: UNMEASURED.base }],
    ]);
  });

  it("finds the location given at the first place of its own document, past the held ones", () => {
    assert(areRepoPaths(PATHS));
    const { file, webhook, recordsFolder } = PATHS;
    const heldDocument: RecordsDocument = {
      file,
      entries: [
        { kind: "read", place: { file, index: 0 } },
        { kind: "read", place: { file, index: 1 } },
      ],
    };
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const repointed = { ...LOCATION, file: webhook, holding: REPOINTED_HOLDING };
    const duplicate: RefusedRecord = {
      place: { file, index: 2 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi
        .fn<HeldRecords["mapDocumentsToReading"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { ...UNMEASURED, records: [{ place, record: location }], refused: [duplicate] },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: { ...UNMEASURED, records: [{ place, record: repointed }], refused: [] },
        }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      records,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: {
        judged: "repointed",
        edit: {
          write: [
            {
              file,
              entries: [
                { kind: "read", place, evidence: REPOINTED_CHAIN },
                { kind: "read", place: { file, index: 1 } },
              ],
            },
          ],
          remove: [],
          removed: [],
        },
        place,
      },
    });
  });

  it("refuses, naming each field, when a field other than evidence differs", () => {
    assert(areRepoPaths(PATHS));
    const { file, webhook, recordsFolder } = PATHS;
    const heldDocument = createHeldDocument(file);
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const holding = { ...HOLDING, whyChain: { ...REPOINTED_CHAIN, owner: "capture 02b0c532" } };
    const reowned = { ...LOCATION, file: webhook, holding };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi
        .fn<HeldRecords["mapDocumentsToReading"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { ...UNMEASURED, records: [{ place, record: location }], refused: [duplicate] },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: { ...UNMEASURED, records: [{ place, record: reowned }], refused: [] },
        }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      records,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: { judged: "not-repointable", differing: [["whyChain", "owner"]] },
    });
  });

  it("says the location is already held, writing nothing, when it reads the same", () => {
    assert(areRepoPaths(PATHS));
    const { file, webhook, recordsFolder } = PATHS;
    const heldDocument = createHeldDocument(file);
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi
        .fn<HeldRecords["mapDocumentsToReading"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { ...UNMEASURED, records: [{ place, record: location }], refused: [duplicate] },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: { ...UNMEASURED, records: [{ place, record: location }], refused: [] },
        }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      records,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({ outcome: "ok", value: { judged: "already-held", heldIn: file } });
  });

  it("says the held location is carried, comparing nothing, when version 1 wrote it", () => {
    assert(areRepoPaths(PATHS));
    const { file, webhook, recordsFolder } = PATHS;
    const heldDocument = createHeldDocument(file);
    const holding: AuthorisedLocation["holding"] = {
      binding: {},
      held: "carried",
      lacks: ["case", "owes", "whyChain"],
      standing: { judgement: "established" },
    };
    const carried = { ...LOCATION, file: webhook, holding };
    const place = { file, index: 0 };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi.fn<HeldRecords["mapDocumentsToReading"]>().mockReturnValueOnce({
        outcome: "ok",
        value: { ...UNMEASURED, records: [{ place, record: carried }], refused: [duplicate] },
      }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      records,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: { judged: "held-carried", place },
    });
  });

  it("says the location is not held when no record shares its identity", () => {
    assert(areRepoPaths(PATHS));
    const { file, webhook, recordsFolder } = PATHS;
    const heldDocument = createHeldDocument(file);
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi
        .fn<HeldRecords["mapDocumentsToReading"]>()
        .mockReturnValueOnce({ outcome: "ok", value: { ...UNMEASURED, records: [], refused: [] } }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      records,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({ outcome: "ok", value: { judged: "not-held" } });
  });

  it("names the refused records that may hold the location when none reads as holding it", () => {
    assert(areRepoPaths(PATHS));
    const { file, webhook, recordsFolder } = PATHS;
    const heldDocument = createHeldDocument(file);
    const unread: RefusedRecord = {
      place: { file, index: 0 },
      refusals: [{ kind: "form-refused", faults: [{ kind: "root-cause-missing" }] }],
      stated: { ...STATED, file: webhook },
    };
    const elsewhere: RefusedRecord = { ...unread, stated: { ...STATED, file } };
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi.fn<HeldRecords["mapDocumentsToReading"]>().mockReturnValueOnce({
        outcome: "ok",
        value: { ...UNMEASURED, records: [], refused: [unread, elsewhere] },
      }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      records,
      request: {
        ...REQUEST,
        file: webhook,
        outsideParty: "zod",
        targetType: "Order",
        flaggedNames: ["first"],
        pattern: "^a",
      },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: { judged: "held-refused", refused: [unread] },
    });
  });

  it.each<{ readonly stating: string; readonly stated: StatedIdentity }>([
    {
      stating: "symptom",
      stated: { answers: { reaches: "whole-symptom", symptom: "loop-keyword" } },
    },
    { stating: "outside party", stated: { outsideParty: "levn" } },
    { stating: "target type", stated: { targetType: "Invoice" } },
    { stating: "flagged name", stated: { flaggedNames: ["last"] } },
    { stating: "pattern", stated: { pattern: "^b" } },
  ])("says not held beside a refused record stating another $stating", ({ stated }) => {
    assert(areRepoPaths(PATHS));
    const { file, webhook, recordsFolder } = PATHS;
    const heldDocument = createHeldDocument(file);
    const elsewhere: RefusedRecord = {
      place: { file, index: 0 },
      refusals: [{ kind: "form-refused", faults: [{ kind: "root-cause-missing" }] }],
      stated: { ...STATED, file: webhook, ...stated },
    };
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi.fn<HeldRecords["mapDocumentsToReading"]>().mockReturnValueOnce({
        outcome: "ok",
        value: { ...UNMEASURED, records: [], refused: [elsewhere] },
      }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      records,
      request: {
        ...REQUEST,
        file: webhook,
        outsideParty: "zod",
        targetType: "Order",
        flaggedNames: ["first"],
        pattern: "^a",
      },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({ outcome: "ok", value: { judged: "not-held" } });
  });

  it("refuses with the reading's refusals of the given record", () => {
    assert(areRepoPaths(PATHS));
    const { file, webhook, recordsFolder } = PATHS;
    const heldDocument = createHeldDocument(file);
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi.fn<HeldRecords["mapDocumentsToReading"]>().mockReturnValueOnce({
        outcome: "ok",
        value: {
          ...UNMEASURED,
          records: [{ place, record: location }],
          refused: [
            {
              place: { file, index: 1 },
              refusals: [{ kind: "unknown-symptom", symptom: "claimed-type" }],
            },
          ],
        },
      }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      records,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: {
        judged: "refused",
        refusals: [{ kind: "unknown-symptom", symptom: "claimed-type" }],
      },
    });
  });

  it("refuses with the reading's refusals when the given record is refused on its own", () => {
    assert(areRepoPaths(PATHS));
    const { file, webhook, recordsFolder } = PATHS;
    const heldDocument = createHeldDocument(file);
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const refusal: RecordRefusal = { kind: "no-check-named", symptom: "claimed-type" };
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi
        .fn<HeldRecords["mapDocumentsToReading"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { ...UNMEASURED, records: [{ place, record: location }], refused: [duplicate] },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: { ...UNMEASURED, records: [], refused: [{ place, refusals: [refusal] }] },
        }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      records,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: { judged: "refused", refusals: [refusal] },
    });
  });

  it("says the location is not held when the record it repeats is no authorised location", () => {
    assert(areRepoPaths(PATHS));
    const { file, webhook, recordsFolder } = PATHS;
    const heldDocument = createHeldDocument(file);
    const place = { file, index: 0 };
    const debt: Debt = {
      kind: "debt",
      symptom: CLAIMED_TYPE,
      reach: { reaches: "whole-symptom" },
      file: webhook,
      holding: { held: "stated" },
    };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi.fn<HeldRecords["mapDocumentsToReading"]>().mockReturnValueOnce({
        outcome: "ok",
        value: { ...UNMEASURED, records: [{ place, record: debt }], refused: [duplicate] },
      }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      records,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({ outcome: "ok", value: { judged: "not-held" } });
  });

  it("fails as the reader does when the given record cannot be read on its own", () => {
    assert(areRepoPaths(PATHS));
    const { file, webhook, recordsFolder } = PATHS;
    const heldDocument = createHeldDocument(file);
    const failure: RecordsEditFailure = {
      kind: "records-documents",
      refusals: [{ kind: "not-a-records-file", file: webhook }],
    };
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi
        .fn<HeldRecords["mapDocumentsToReading"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { ...UNMEASURED, records: [{ place, record: location }], refused: [duplicate] },
        })
        .mockReturnValueOnce({ outcome: "failed", error: failure.refusals }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      records,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({ outcome: "failed", error: failure });
  });
});
