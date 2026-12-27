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
import type { WhyChain } from "../../domain/records/why-chain.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { AuthoriseRequest } from "../ports/authorising.ts";
import type { RecordsEditFailure, RecordsEditor } from "../ports/records/records-editor.ts";
import type { RecordsReader } from "../ports/records/records-reader.ts";
import { createEvidenceRepointing, type EvidenceRepointingPorts } from "./evidence-repointing.ts";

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

const PATHS = [FILE, WEBHOOK, "hone-records"] as const;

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

const ADDITION = {
  file: FILE,
  entry: {
    answers: "claimed-type",
    file: WEBHOOK,
    case: "gives-a-value-its-type",
    owes: "declared-not-asserted",
    whyChain: REPOINTED_CHAIN,
  },
};

const UNMEASURED = {
  notes: [],
  base: { measured: "no", base: { state: "not-given" } },
} as const;

describe("hone authorise --repoint over a held location", () => {
  it("writes what the editor gives when only the evidence differs", () => {
    const paths = everyOk({ entries: PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, webhook, recordsFolder] = paths.value;
    const heldDocument = { file, document: { version: 2, records: ["held"] } };
    const addedDocument = { file, document: { version: 2, records: ["held", "added"] } };
    const aloneDocument = { file, document: { version: 2, records: ["added"] } };
    const replacedDocument = { file, document: { version: 2, records: ["replaced"] } };
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const repointed = { ...LOCATION, file: webhook, holding: REPOINTED_HOLDING };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const recordsEditor: EvidenceRepointingPorts["recordsEditor"] = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [addedDocument] })
        .mockReturnValueOnce({ outcome: "ok", value: [aloneDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValueOnce({ file, index: 1 })
        .mockReturnValueOnce(place),
      replaceEvidence: vi
        .fn<RecordsEditor["replaceEvidence"]>()
        .mockReturnValue({ outcome: "ok", value: [replacedDocument] }),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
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
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: {
        judged: "repointed",
        edit: { write: [replacedDocument], remove: [] },
        place,
      },
    });
  });

  it("hands the editor the held documents, the held place and the evidence given", () => {
    const paths = everyOk({ entries: PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, webhook, recordsFolder] = paths.value;
    const heldDocument = { file, document: { version: 2, records: ["held"] } };
    const addedDocument = { file, document: { version: 2, records: ["held", "added"] } };
    const aloneDocument = { file, document: { version: 2, records: ["added"] } };
    const replacedDocument = { file, document: { version: 2, records: ["replaced"] } };
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const repointed = { ...LOCATION, file: webhook, holding: REPOINTED_HOLDING };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const recordsEditor: EvidenceRepointingPorts["recordsEditor"] = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [addedDocument] })
        .mockReturnValueOnce({ outcome: "ok", value: [aloneDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValueOnce({ file, index: 1 })
        .mockReturnValueOnce(place),
      replaceEvidence: vi
        .fn<RecordsEditor["replaceEvidence"]>()
        .mockReturnValue({ outcome: "ok", value: [replacedDocument] }),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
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
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(recordsEditor.replaceEvidence).toHaveBeenCalledWith({
      documents: [heldDocument],
      replacement: { place, evidence: REPOINTED_CHAIN },
    });
  });

  it("reads the location given on its own, so the held one cannot stand in for it", () => {
    const paths = everyOk({ entries: PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, webhook, recordsFolder] = paths.value;
    const heldDocument = { file, document: { version: 2, records: ["held"] } };
    const otherDocument = { file: webhook, document: { version: 2, records: ["other"] } };
    const addedDocument = { file, document: { version: 2, records: ["held", "added"] } };
    const aloneDocument = { file, document: { version: 2, records: ["added"] } };
    const replacedDocument = { file, document: { version: 2, records: ["replaced"] } };
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const repointed = { ...LOCATION, file: webhook, holding: REPOINTED_HOLDING };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const recordsEditor: EvidenceRepointingPorts["recordsEditor"] = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [addedDocument] })
        .mockReturnValueOnce({ outcome: "ok", value: [aloneDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValueOnce({ file, index: 1 })
        .mockReturnValueOnce(place),
      replaceEvidence: vi
        .fn<RecordsEditor["replaceEvidence"]>()
        .mockReturnValue({ outcome: "ok", value: [replacedDocument] }),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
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
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: webhook },
      documents: [otherDocument, heldDocument],
      content: CONTENT,
    });

    const { calls } = vi.mocked(recordsReader.recordsReadingOf).mock;

    expect(calls).toEqual([
      [{ documents: [otherDocument, addedDocument], content: CONTENT, base: UNMEASURED.base }],
      [{ documents: [aloneDocument], content: CONTENT, base: UNMEASURED.base }],
    ]);
  });

  it("hands the editor the location given as the only record of its own document", () => {
    const paths = everyOk({ entries: PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, webhook, recordsFolder] = paths.value;
    const heldDocument = { file, document: { version: 2, records: ["held"] } };
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const repointed = { ...LOCATION, file: webhook, holding: REPOINTED_HOLDING };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const recordsEditor: EvidenceRepointingPorts["recordsEditor"] = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValueOnce({ file, index: 1 })
        .mockReturnValueOnce(place),
      replaceEvidence: vi
        .fn<RecordsEditor["replaceEvidence"]>()
        .mockReturnValue({ outcome: "ok", value: [] }),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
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
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(recordsEditor.documentsWithAdded).toHaveBeenLastCalledWith({
      documents: [],
      additions: [ADDITION],
    });
  });

  it("asks where the location given sits with no other document beside it", () => {
    const paths = everyOk({ entries: PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, webhook, recordsFolder] = paths.value;
    const heldDocument = { file, document: { version: 2, records: ["held"] } };
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const repointed = { ...LOCATION, file: webhook, holding: REPOINTED_HOLDING };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const recordsEditor: EvidenceRepointingPorts["recordsEditor"] = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValueOnce({ file, index: 1 })
        .mockReturnValueOnce(place),
      replaceEvidence: vi
        .fn<RecordsEditor["replaceEvidence"]>()
        .mockReturnValue({ outcome: "ok", value: [] }),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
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
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(recordsEditor.placeOfAddition).toHaveBeenLastCalledWith({
      documents: [],
      addition: ADDITION,
    });
  });

  it("refuses, naming each field, when a field other than evidence differs", () => {
    const paths = everyOk({ entries: PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, webhook, recordsFolder] = paths.value;
    const heldDocument = { file, document: { version: 2, records: ["held"] } };
    const addedDocument = { file, document: { version: 2, records: ["held", "added"] } };
    const aloneDocument = { file, document: { version: 2, records: ["added"] } };
    const replacedDocument = { file, document: { version: 2, records: ["replaced"] } };
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const holding = { ...HOLDING, whyChain: { ...REPOINTED_CHAIN, owner: "capture 02b0c532" } };
    const reowned = { ...LOCATION, file: webhook, holding };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const recordsEditor: EvidenceRepointingPorts["recordsEditor"] = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [addedDocument] })
        .mockReturnValueOnce({ outcome: "ok", value: [aloneDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValueOnce({ file, index: 1 })
        .mockReturnValueOnce(place),
      replaceEvidence: vi
        .fn<RecordsEditor["replaceEvidence"]>()
        .mockReturnValue({ outcome: "ok", value: [replacedDocument] }),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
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
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: { judged: "not-repointable", differing: [["whyChain", "owner"]] },
    });
    expect(recordsEditor.replaceEvidence).not.toHaveBeenCalled();
  });

  it("says the location is already held, writing nothing, when it reads the same", () => {
    const paths = everyOk({ entries: PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, webhook, recordsFolder] = paths.value;
    const heldDocument = { file, document: { version: 2, records: ["held"] } };
    const addedDocument = { file, document: { version: 2, records: ["held", "added"] } };
    const aloneDocument = { file, document: { version: 2, records: ["added"] } };
    const replacedDocument = { file, document: { version: 2, records: ["replaced"] } };
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const recordsEditor: EvidenceRepointingPorts["recordsEditor"] = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [addedDocument] })
        .mockReturnValueOnce({ outcome: "ok", value: [aloneDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValueOnce({ file, index: 1 })
        .mockReturnValueOnce(place),
      replaceEvidence: vi
        .fn<RecordsEditor["replaceEvidence"]>()
        .mockReturnValue({ outcome: "ok", value: [replacedDocument] }),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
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
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({ outcome: "ok", value: { judged: "already-held", heldIn: file } });
    expect(recordsEditor.replaceEvidence).not.toHaveBeenCalled();
  });

  it("says the held location is carried, comparing nothing, when version 1 wrote it", () => {
    const paths = everyOk({ entries: PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, webhook, recordsFolder] = paths.value;
    const heldDocument = { file, document: { version: 2, records: ["held"] } };
    const addedDocument = { file, document: { version: 2, records: ["held", "added"] } };
    const holding: AuthorisedLocation["holding"] = {
      binding: {},
      held: "carried",
      entry: {},
      lacks: ["case", "owes", "whyChain"],
      standing: { judgement: "established" },
    };
    const carried = { ...LOCATION, file: webhook, holding };
    const place = { file, index: 0 };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const recordsEditor: EvidenceRepointingPorts["recordsEditor"] = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [addedDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file, index: 1 }),
      replaceEvidence: vi.fn<RecordsEditor["replaceEvidence"]>(),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValueOnce({
        outcome: "ok",
        value: { ...UNMEASURED, records: [{ place, record: carried }], refused: [duplicate] },
      }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: { judged: "held-carried", place },
    });
    expect(recordsEditor.replaceEvidence).not.toHaveBeenCalled();
  });

  it("says the location is not held when no record shares its identity", () => {
    const paths = everyOk({ entries: PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, webhook, recordsFolder] = paths.value;
    const heldDocument = { file, document: { version: 2, records: ["held"] } };
    const addedDocument = { file, document: { version: 2, records: ["held", "added"] } };
    const recordsEditor: EvidenceRepointingPorts["recordsEditor"] = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [addedDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file, index: 1 }),
      replaceEvidence: vi.fn<RecordsEditor["replaceEvidence"]>(),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({ outcome: "ok", value: { ...UNMEASURED, records: [], refused: [] } }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({ outcome: "ok", value: { judged: "not-held" } });
    expect(recordsEditor.replaceEvidence).not.toHaveBeenCalled();
  });

  it("names the refused records that may hold the location when none reads as holding it", () => {
    const paths = everyOk({ entries: PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, webhook, recordsFolder] = paths.value;
    const heldDocument = { file, document: { version: 2, records: ["held"] } };
    const addedDocument = { file, document: { version: 2, records: ["held", "added"] } };
    const unread: RefusedRecord = {
      place: { file, index: 0 },
      refusals: [{ kind: "form-refused", faults: [{ kind: "root-cause-missing" }] }],
      stated: { ...STATED, file: webhook },
    };
    const elsewhere: RefusedRecord = { ...unread, stated: { ...STATED, file } };
    const recordsEditor: EvidenceRepointingPorts["recordsEditor"] = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [addedDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file, index: 1 }),
      replaceEvidence: vi.fn<RecordsEditor["replaceEvidence"]>(),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValueOnce({
        outcome: "ok",
        value: { ...UNMEASURED, records: [], refused: [unread, elsewhere] },
      }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      recordsReader,
      recordsEditor,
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
    expect(recordsEditor.replaceEvidence).not.toHaveBeenCalled();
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
    const paths = everyOk({ entries: PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, webhook, recordsFolder] = paths.value;
    const heldDocument = { file, document: { version: 2, records: ["held"] } };
    const addedDocument = { file, document: { version: 2, records: ["held", "added"] } };
    const elsewhere: RefusedRecord = {
      place: { file, index: 0 },
      refusals: [{ kind: "form-refused", faults: [{ kind: "root-cause-missing" }] }],
      stated: { ...STATED, file: webhook, ...stated },
    };
    const recordsEditor: EvidenceRepointingPorts["recordsEditor"] = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [addedDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file, index: 1 }),
      replaceEvidence: vi.fn<RecordsEditor["replaceEvidence"]>(),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValueOnce({
        outcome: "ok",
        value: { ...UNMEASURED, records: [], refused: [elsewhere] },
      }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      recordsReader,
      recordsEditor,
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
    const paths = everyOk({ entries: PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, webhook, recordsFolder] = paths.value;
    const heldDocument = { file, document: { version: 2, records: ["held"] } };
    const addedDocument = { file, document: { version: 2, records: ["held", "added"] } };
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const recordsEditor: EvidenceRepointingPorts["recordsEditor"] = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [addedDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file, index: 1 }),
      replaceEvidence: vi.fn<RecordsEditor["replaceEvidence"]>(),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValueOnce({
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
      recordsReader,
      recordsEditor,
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
    expect(recordsEditor.replaceEvidence).not.toHaveBeenCalled();
  });

  it("refuses with the reading's refusals when the given record is refused on its own", () => {
    const paths = everyOk({ entries: PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, webhook, recordsFolder] = paths.value;
    const heldDocument = { file, document: { version: 2, records: ["held"] } };
    const addedDocument = { file, document: { version: 2, records: ["held", "added"] } };
    const aloneDocument = { file, document: { version: 2, records: ["added"] } };
    const replacedDocument = { file, document: { version: 2, records: ["replaced"] } };
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const refusal: RecordRefusal = { kind: "no-check-named", symptom: "claimed-type" };
    const recordsEditor: EvidenceRepointingPorts["recordsEditor"] = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [addedDocument] })
        .mockReturnValueOnce({ outcome: "ok", value: [aloneDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValueOnce({ file, index: 1 })
        .mockReturnValueOnce(place),
      replaceEvidence: vi
        .fn<RecordsEditor["replaceEvidence"]>()
        .mockReturnValue({ outcome: "ok", value: [replacedDocument] }),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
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
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: { judged: "refused", refusals: [refusal] },
    });
    expect(recordsEditor.replaceEvidence).not.toHaveBeenCalled();
  });

  it("says the location is not held when the record it repeats is no authorised location", () => {
    const paths = everyOk({ entries: PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, webhook, recordsFolder] = paths.value;
    const heldDocument = { file, document: { version: 2, records: ["held"] } };
    const addedDocument = { file, document: { version: 2, records: ["held", "added"] } };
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
    const recordsEditor: EvidenceRepointingPorts["recordsEditor"] = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [addedDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file, index: 1 }),
      replaceEvidence: vi.fn<RecordsEditor["replaceEvidence"]>(),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValueOnce({
        outcome: "ok",
        value: { ...UNMEASURED, records: [{ place, record: debt }], refused: [duplicate] },
      }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({ outcome: "ok", value: { judged: "not-held" } });
    expect(recordsEditor.replaceEvidence).not.toHaveBeenCalled();
  });

  it("fails as the editor does when it cannot replace the evidence", () => {
    const paths = everyOk({ entries: PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, webhook, recordsFolder] = paths.value;
    const heldDocument = { file, document: { version: 2, records: ["held"] } };
    const addedDocument = { file, document: { version: 2, records: ["held", "added"] } };
    const aloneDocument = { file, document: { version: 2, records: ["added"] } };
    const failure: RecordsEditFailure = {
      kind: "records-documents",
      refusals: [{ kind: "not-a-records-file", file: webhook }],
    };
    const place = { file, index: 0 };
    const location = { ...LOCATION, file: webhook };
    const repointed = { ...LOCATION, file: webhook, holding: REPOINTED_HOLDING };
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: place }],
    };
    const recordsEditor: EvidenceRepointingPorts["recordsEditor"] = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [addedDocument] })
        .mockReturnValueOnce({ outcome: "ok", value: [aloneDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValueOnce({ file, index: 1 })
        .mockReturnValueOnce(place),
      replaceEvidence: vi
        .fn<RecordsEditor["replaceEvidence"]>()
        .mockReturnValue({ outcome: "failed", error: failure }),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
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
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({ outcome: "failed", error: failure });
  });

  it("fails as the editor does when it cannot write the given record on its own", () => {
    const paths = everyOk({ entries: PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, webhook, recordsFolder] = paths.value;
    const heldDocument = { file, document: { version: 2, records: ["held"] } };
    const addedDocument = { file, document: { version: 2, records: ["held", "added"] } };
    const replacedDocument = { file, document: { version: 2, records: ["replaced"] } };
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
    const recordsEditor: EvidenceRepointingPorts["recordsEditor"] = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [addedDocument] })
        .mockReturnValueOnce({ outcome: "failed", error: failure }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValueOnce({ file, index: 1 })
        .mockReturnValueOnce(place),
      replaceEvidence: vi
        .fn<RecordsEditor["replaceEvidence"]>()
        .mockReturnValue({ outcome: "ok", value: [replacedDocument] }),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValueOnce({
        outcome: "ok",
        value: { ...UNMEASURED, records: [{ place, record: location }], refused: [duplicate] },
      }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({ outcome: "failed", error: failure });
    expect(recordsEditor.replaceEvidence).not.toHaveBeenCalled();
  });

  it("fails as the reader does when the given record cannot be read on its own", () => {
    const paths = everyOk({ entries: PATHS, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [file, webhook, recordsFolder] = paths.value;
    const heldDocument = { file, document: { version: 2, records: ["held"] } };
    const addedDocument = { file, document: { version: 2, records: ["held", "added"] } };
    const aloneDocument = { file, document: { version: 2, records: ["added"] } };
    const replacedDocument = { file, document: { version: 2, records: ["replaced"] } };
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
    const recordsEditor: EvidenceRepointingPorts["recordsEditor"] = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValueOnce({ outcome: "ok", value: [addedDocument] })
        .mockReturnValueOnce({ outcome: "ok", value: [aloneDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValueOnce({ file, index: 1 })
        .mockReturnValueOnce(place),
      replaceEvidence: vi
        .fn<RecordsEditor["replaceEvidence"]>()
        .mockReturnValue({ outcome: "ok", value: [replacedDocument] }),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { ...UNMEASURED, records: [{ place, record: location }], refused: [duplicate] },
        })
        .mockReturnValueOnce({ outcome: "failed", error: failure.refusals }),
    };

    const repointing = createEvidenceRepointing({
      recordsFolder,
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: webhook },
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(repointing).toEqual({ outcome: "failed", error: failure });
    expect(recordsEditor.replaceEvidence).not.toHaveBeenCalled();
  });
});
