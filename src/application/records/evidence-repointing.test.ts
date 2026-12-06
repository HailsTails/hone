import { assert, describe, expect, it, vi } from "vitest";

import type {
  Case,
  Pointed,
  SymptomAddress,
  SymptomCatalogue,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type {
  AuthorisedLocation,
  RecordsDocument,
  RecordsReading,
} from "../../domain/records/hone-records/hone-record.ts";
import type { WhyChain } from "../../domain/records/why-chain.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import type { AuthoriseRequest } from "../ports/authorising.ts";
import type { RecordsEditor } from "../ports/records/records-editor.ts";
import type { RecordsReader } from "../ports/records/records-reader.ts";
import { createEvidenceRepointing } from "./evidence-repointing.ts";

const CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [],
  clauses: [],
  checks: [],
  namedBans: [],
};

const FILE = "hone-records/authorised-locations/claimed-type.json";

const HELD_PLACE = { index: 0 };

const ADDED_PLACE = { index: 1 };

const HELD_DOCUMENT = { document: { version: 2, records: ["held"] } } satisfies Omit<
  RecordsDocument,
  "file"
>;

const ADDED_DOCUMENT = {
  document: { version: 2, records: ["held", "added"] },
} satisfies Omit<RecordsDocument, "file">;

const REPLACED_DOCUMENT = {
  document: { version: 2, records: ["replaced"] },
} satisfies Omit<RecordsDocument, "file">;

const CLAIMED_TYPE: SymptomAddress = { ruleSet: TOOL_RULE_SET, name: "claimed-type" };

const OWES: Pointed = {
  kind: "rule",
  rule: {
    name: "declared-not-asserted",
    title: "Declared, not asserted",
    principle: { name: "one-place-decides", title: "One place decides" },
    standing: "accepted",
  },
};

const GIVES_A_VALUE_ITS_TYPE: Case = {
  name: "gives-a-value-its-type",
  title: "Gives a value its type",
  standing: "accepted",
  owes: [OWES],
};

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

const HELD = {
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: { name: "cast-expressions", symptom: CLAIMED_TYPE } },
  holding: {
    binding: {},
    held: "stated",
    owing: { matches: "the-catalogue", case: GIVES_A_VALUE_ITS_TYPE, owes: OWES },
    whyChain: WHY_CHAIN,
  },
} satisfies Omit<AuthorisedLocation, "file">;

const REPOINTED = {
  ...HELD,
  holding: {
    binding: {},
    held: "stated",
    owing: { matches: "the-catalogue", case: GIVES_A_VALUE_ITS_TYPE, owes: OWES },
    whyChain: { ...WHY_CHAIN, rootEvidence: "`git grep root` shows src/root.ts:12" },
  },
} satisfies Omit<AuthorisedLocation, "file">;

const REQUEST = {
  answers: CLAIMED_TYPE,
  case: "gives-a-value-its-type",
  owes: "declared-not-asserted",
  whys: WHY_CHAIN.whys,
  rootCause: WHY_CHAIN.rootCause,
  rootEvidence: "`git grep root` shows src/root.ts:12",
  readback: WHY_CHAIN.readback,
  owner: WHY_CHAIN.owner,
} satisfies Omit<AuthoriseRequest, "file">;

const createHeldAndDuplicated = (request: {
  readonly recordsFile: RepoPath;
  readonly sourceFile: RepoPath;
}): RecordsReading => {
  const heldPlace = { ...HELD_PLACE, file: request.recordsFile };
  return {
    records: [{ place: heldPlace, record: { ...HELD, file: request.sourceFile } }],
    refused: [
      {
        place: { ...ADDED_PLACE, file: request.recordsFile },
        refusals: [{ kind: "duplicate", of: heldPlace }],
      },
    ],
    notes: [],
    base: { measured: "no", base: { state: "not-given" } },
  };
};

const editorFor = (
  recordsFile: RepoPath,
): Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition" | "replaceRecord"> => ({
  documentsWithAdded: vi
    .fn<RecordsEditor["documentsWithAdded"]>()
    .mockReturnValue({ outcome: "ok", value: [{ ...ADDED_DOCUMENT, file: recordsFile }] }),
  placeOfAddition: vi
    .fn<RecordsEditor["placeOfAddition"]>()
    .mockReturnValue({ ...ADDED_PLACE, file: recordsFile }),
  replaceRecord: vi
    .fn<RecordsEditor["replaceRecord"]>()
    .mockReturnValue({ outcome: "ok", value: [{ ...REPLACED_DOCUMENT, file: recordsFile }] }),
});

describe("hone authorise --repoint over a held location", () => {
  it("replaces the held location in place when only its evidence differs", () => {
    const recordsFile = createRepoPath(FILE);
    assert(recordsFile.outcome === "ok");
    const sourceFile = createRepoPath("src/adapters/webhook.ts");
    assert(sourceFile.outcome === "ok");
    const heldAndDuplicated = createHeldAndDuplicated({
      recordsFile: recordsFile.value,
      sourceFile: sourceFile.value,
    });
    const recordsEditor = editorFor(recordsFile.value);
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({ outcome: "ok", value: heldAndDuplicated })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            ...heldAndDuplicated,
            records: [
              {
                place: { ...HELD_PLACE, file: recordsFile.value },
                record: { ...REPOINTED, file: sourceFile.value },
              },
            ],
            refused: [],
          },
        }),
    };

    const repointing = createEvidenceRepointing({
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: sourceFile.value },
      documents: [{ ...HELD_DOCUMENT, file: recordsFile.value }],
      catalogue: CATALOGUE,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: {
        judged: "repointed",
        edit: { write: [{ ...REPLACED_DOCUMENT, file: recordsFile.value }], remove: [] },
        place: { ...HELD_PLACE, file: recordsFile.value },
      },
    });
    expect(recordsEditor.replaceRecord).toHaveBeenCalledWith({
      documents: [{ ...HELD_DOCUMENT, file: recordsFile.value }],
      replacement: {
        place: { ...HELD_PLACE, file: recordsFile.value },
        entry: {
          answers: "claimed-type",
          file: "src/adapters/webhook.ts",
          case: "gives-a-value-its-type",
          owes: "declared-not-asserted",
          whyChain: {
            whys: WHY_CHAIN.whys,
            rootCause: "The root.",
            rootEvidence: "`git grep root` shows src/root.ts:12",
            readback: "The root, therefore five.",
            owner: "capture 01a0b421",
          },
        },
      },
    });
  });

  it("refuses, naming each field, when a field other than evidence differs", () => {
    const recordsFile = createRepoPath(FILE);
    assert(recordsFile.outcome === "ok");
    const sourceFile = createRepoPath("src/adapters/webhook.ts");
    assert(sourceFile.outcome === "ok");
    const heldAndDuplicated = createHeldAndDuplicated({
      recordsFile: recordsFile.value,
      sourceFile: sourceFile.value,
    });
    const recordsEditor = editorFor(recordsFile.value);
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({ outcome: "ok", value: heldAndDuplicated })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            ...heldAndDuplicated,
            records: [
              {
                place: { ...HELD_PLACE, file: recordsFile.value },
                record: {
                  ...HELD,
                  file: sourceFile.value,
                  holding: {
                    binding: {},
                    held: "stated",
                    owing: { matches: "the-catalogue", case: GIVES_A_VALUE_ITS_TYPE, owes: OWES },
                    whyChain: { ...WHY_CHAIN, owner: "capture 02b0c532" },
                  },
                },
              },
            ],
            refused: [],
          },
        }),
    };

    const repointing = createEvidenceRepointing({
      recordsReader,
      recordsEditor,
      request: {
        ...REQUEST,
        file: sourceFile.value,
        rootEvidence: WHY_CHAIN.rootEvidence,
        owner: "capture 02b0c532",
      },
      documents: [{ ...HELD_DOCUMENT, file: recordsFile.value }],
      catalogue: CATALOGUE,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: { judged: "not-repointable", differing: [["whyChain", "owner"]] },
    });
  });

  it("says the location is already held when nothing differs, evidence included", () => {
    const sourceFile = createRepoPath("src/adapters/webhook.ts");
    assert(sourceFile.outcome === "ok");
    const recordsFile = createRepoPath(FILE);
    assert(recordsFile.outcome === "ok");
    const heldAndDuplicated = createHeldAndDuplicated({
      recordsFile: recordsFile.value,
      sourceFile: sourceFile.value,
    });

    const recordsEditor = editorFor(recordsFile.value);
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({ outcome: "ok", value: heldAndDuplicated })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            ...heldAndDuplicated,
            refused: [],
          },
        }),
    };

    const repointing = createEvidenceRepointing({
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: sourceFile.value, rootEvidence: WHY_CHAIN.rootEvidence },
      documents: [{ ...HELD_DOCUMENT, file: recordsFile.value }],
      catalogue: CATALOGUE,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: { judged: "already-held", heldIn: recordsFile.value },
    });
  });

  it("says the location is not held, replacing nothing, when no held record shares its identity", () => {
    const sourceFile = createRepoPath("src/adapters/webhook.ts");
    assert(sourceFile.outcome === "ok");
    const recordsFile = createRepoPath(FILE);
    assert(recordsFile.outcome === "ok");
    const heldAndDuplicated = createHeldAndDuplicated({
      recordsFile: recordsFile.value,
      sourceFile: sourceFile.value,
    });
    const recordsEditor = editorFor(recordsFile.value);
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
        outcome: "ok",
        value: {
          ...heldAndDuplicated,
          refused: [],
        },
      }),
    };

    const repointing = createEvidenceRepointing({
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: sourceFile.value },
      documents: [{ ...HELD_DOCUMENT, file: recordsFile.value }],
      catalogue: CATALOGUE,
    });

    expect(repointing).toEqual({ outcome: "ok", value: { judged: "not-held" } });
    expect(recordsEditor.replaceRecord).not.toHaveBeenCalled();
  });

  it("refuses with the reading's refusals of the given record, replacing nothing", () => {
    const recordsFile = createRepoPath(FILE);
    assert(recordsFile.outcome === "ok");
    const sourceFile = createRepoPath("src/adapters/webhook.ts");
    assert(sourceFile.outcome === "ok");
    const heldAndDuplicated = createHeldAndDuplicated({
      recordsFile: recordsFile.value,
      sourceFile: sourceFile.value,
    });
    const recordsEditor = editorFor(recordsFile.value);
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
        outcome: "ok",
        value: {
          ...heldAndDuplicated,
          refused: [
            {
              place: { ...ADDED_PLACE, file: recordsFile.value },
              refusals: [{ kind: "unknown-symptom", symptom: "claimed-type" }],
            },
          ],
        },
      }),
    };

    const repointing = createEvidenceRepointing({
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: sourceFile.value },
      documents: [{ ...HELD_DOCUMENT, file: recordsFile.value }],
      catalogue: CATALOGUE,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: {
        judged: "refused",
        refusals: [{ kind: "unknown-symptom", symptom: "claimed-type" }],
      },
    });
    expect(recordsEditor.replaceRecord).not.toHaveBeenCalled();
  });

  it("refuses with the reading's refusals of the replaced record", () => {
    const recordsFile = createRepoPath(FILE);
    assert(recordsFile.outcome === "ok");
    const sourceFile = createRepoPath("src/adapters/webhook.ts");
    assert(sourceFile.outcome === "ok");
    const heldAndDuplicated = createHeldAndDuplicated({
      recordsFile: recordsFile.value,
      sourceFile: sourceFile.value,
    });
    const recordsEditor = editorFor(recordsFile.value);
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({ outcome: "ok", value: heldAndDuplicated })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            ...heldAndDuplicated,
            records: [],
            refused: [
              {
                place: { ...HELD_PLACE, file: recordsFile.value },
                refusals: [
                  { kind: "form-refused", issues: [{ path: ["whyChain"], message: "too short" }] },
                ],
              },
            ],
          },
        }),
    };

    const repointing = createEvidenceRepointing({
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: sourceFile.value },
      documents: [{ ...HELD_DOCUMENT, file: recordsFile.value }],
      catalogue: CATALOGUE,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: {
        judged: "refused",
        refusals: [
          { kind: "form-refused", issues: [{ path: ["whyChain"], message: "too short" }] },
        ],
      },
    });
  });

  it("says the location is not held when the replaced record reads as no location", () => {
    const sourceFile = createRepoPath("src/adapters/webhook.ts");
    assert(sourceFile.outcome === "ok");
    const recordsFile = createRepoPath(FILE);
    assert(recordsFile.outcome === "ok");
    const heldAndDuplicated = createHeldAndDuplicated({
      recordsFile: recordsFile.value,
      sourceFile: sourceFile.value,
    });
    const recordsEditor = editorFor(recordsFile.value);
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({ outcome: "ok", value: heldAndDuplicated })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            ...heldAndDuplicated,
            records: [],
            refused: [],
          },
        }),
    };

    const repointing = createEvidenceRepointing({
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: sourceFile.value },
      documents: [{ ...HELD_DOCUMENT, file: recordsFile.value }],
      catalogue: CATALOGUE,
    });

    expect(repointing).toEqual({ outcome: "ok", value: { judged: "not-held" } });
  });
});
