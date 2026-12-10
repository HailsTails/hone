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
import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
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

const FILE = repoPathOf("hone-records/authorised-locations/claimed-type.json");

const HELD_PLACE = { file: FILE, index: 0 };

const ADDED_PLACE = { file: FILE, index: 1 };

const HELD_DOCUMENT: RecordsDocument = { file: FILE, document: { version: 2, records: ["held"] } };

const ADDED_DOCUMENT: RecordsDocument = {
  file: FILE,
  document: { version: 2, records: ["held", "added"] },
};

const REPLACED_DOCUMENT: RecordsDocument = {
  file: FILE,
  document: { version: 2, records: ["replaced"] },
};

const CLAIMED_TYPE: SymptomAddress = { ruleSet: TOOL_RULE_SET, name: "claimed-type" };

const OWES: Pointed = {
  kind: "rule",
  rule: {
    ruleSet: TOOL_RULE_SET,
    name: "declared-not-asserted",
    title: "Declared, not asserted",
    principle: { ruleSet: TOOL_RULE_SET, name: "one-place-decides", title: "One place decides" },
    standing: "accepted",
  },
};

const GIVES_A_VALUE_ITS_TYPE: Case = {
  ruleSet: TOOL_RULE_SET,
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

const HELD: AuthorisedLocation = {
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: { name: "cast-expressions", symptom: CLAIMED_TYPE } },
  file: repoPathOf("src/adapters/webhook.ts"),
  holding: {
    binding: {},
    held: "stated",
    owing: { matches: "the-catalogue", case: GIVES_A_VALUE_ITS_TYPE, owes: OWES },
    whyChain: WHY_CHAIN,
  },
};

const REPOINTED: AuthorisedLocation = {
  ...HELD,
  holding: {
    binding: {},
    held: "stated",
    owing: { matches: "the-catalogue", case: GIVES_A_VALUE_ITS_TYPE, owes: OWES },
    whyChain: { ...WHY_CHAIN, rootEvidence: "`git grep root` shows src/root.ts:12" },
  },
};

const REQUEST: AuthoriseRequest = {
  answers: CLAIMED_TYPE,
  file: repoPathOf("src/adapters/webhook.ts"),
  case: "gives-a-value-its-type",
  owes: "declared-not-asserted",
  whys: WHY_CHAIN.whys,
  rootCause: WHY_CHAIN.rootCause,
  rootEvidence: "`git grep root` shows src/root.ts:12",
  readback: WHY_CHAIN.readback,
  owner: WHY_CHAIN.owner,
};

const HELD_AND_DUPLICATED: RecordsReading = {
  records: [{ place: HELD_PLACE, record: HELD }],
  refused: [{ place: ADDED_PLACE, refusals: [{ kind: "duplicate", of: HELD_PLACE }] }],
  notes: [],
  base: { measured: "no", base: { state: "not-given" } },
};

const editorFor = (): Pick<
  RecordsEditor,
  "documentsWithAdded" | "placeOfAddition" | "replaceRecord"
> => ({
  documentsWithAdded: vi
    .fn<RecordsEditor["documentsWithAdded"]>()
    .mockReturnValue({ outcome: "ok", value: [ADDED_DOCUMENT] }),
  placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>().mockReturnValue(ADDED_PLACE),
  replaceRecord: vi
    .fn<RecordsEditor["replaceRecord"]>()
    .mockReturnValue({ outcome: "ok", value: [REPLACED_DOCUMENT] }),
});

describe("hone authorise --repoint over a held location", () => {
  it("replaces the held location in place when only its evidence differs", () => {
    const recordsEditor = editorFor();
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({ outcome: "ok", value: HELD_AND_DUPLICATED })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            ...HELD_AND_DUPLICATED,
            records: [{ place: HELD_PLACE, record: REPOINTED }],
            refused: [],
          },
        }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const repointing = createEvidenceRepointing({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request: REQUEST,
      documents: [HELD_DOCUMENT],
      catalogue: CATALOGUE,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: {
        judged: "repointed",
        edit: { write: [REPLACED_DOCUMENT], remove: [] },
        place: HELD_PLACE,
      },
    });
    expect(recordsEditor.replaceRecord).toHaveBeenCalledWith({
      documents: [HELD_DOCUMENT],
      replacement: {
        place: HELD_PLACE,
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
    const recordsEditor = editorFor();
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({ outcome: "ok", value: HELD_AND_DUPLICATED })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            ...HELD_AND_DUPLICATED,
            records: [
              {
                place: HELD_PLACE,
                record: {
                  ...HELD,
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
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const repointing = createEvidenceRepointing({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, rootEvidence: WHY_CHAIN.rootEvidence, owner: "capture 02b0c532" },
      documents: [HELD_DOCUMENT],
      catalogue: CATALOGUE,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: { judged: "not-repointable", differing: [["whyChain", "owner"]] },
    });
  });

  it("says the location is already held when nothing differs, evidence included", () => {
    const recordsEditor = editorFor();
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({ outcome: "ok", value: HELD_AND_DUPLICATED })
        .mockReturnValueOnce({ outcome: "ok", value: { ...HELD_AND_DUPLICATED, refused: [] } }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const repointing = createEvidenceRepointing({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, rootEvidence: WHY_CHAIN.rootEvidence },
      documents: [HELD_DOCUMENT],
      catalogue: CATALOGUE,
    });

    expect(repointing).toEqual({
      outcome: "ok",
      value: { judged: "already-held", heldIn: FILE },
    });
  });

  it("says the location is not held, replacing nothing, when no held record shares its identity", () => {
    const recordsEditor = editorFor();
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValue({ outcome: "ok", value: { ...HELD_AND_DUPLICATED, refused: [] } }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const repointing = createEvidenceRepointing({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request: REQUEST,
      documents: [HELD_DOCUMENT],
      catalogue: CATALOGUE,
    });

    expect(repointing).toEqual({ outcome: "ok", value: { judged: "not-held" } });
    expect(recordsEditor.replaceRecord).not.toHaveBeenCalled();
  });

  it("refuses with the reading's refusals of the given record, replacing nothing", () => {
    const recordsEditor = editorFor();
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
        outcome: "ok",
        value: {
          ...HELD_AND_DUPLICATED,
          refused: [
            {
              place: ADDED_PLACE,
              refusals: [{ kind: "unknown-symptom", symptom: "claimed-type" }],
            },
          ],
        },
      }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const repointing = createEvidenceRepointing({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request: REQUEST,
      documents: [HELD_DOCUMENT],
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
    const recordsEditor = editorFor();
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({ outcome: "ok", value: HELD_AND_DUPLICATED })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            ...HELD_AND_DUPLICATED,
            records: [],
            refused: [
              {
                place: HELD_PLACE,
                refusals: [
                  { kind: "form-refused", issues: [{ path: ["whyChain"], message: "too short" }] },
                ],
              },
            ],
          },
        }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const repointing = createEvidenceRepointing({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request: REQUEST,
      documents: [HELD_DOCUMENT],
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
    const recordsEditor = editorFor();
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValueOnce({ outcome: "ok", value: HELD_AND_DUPLICATED })
        .mockReturnValueOnce({
          outcome: "ok",
          value: { ...HELD_AND_DUPLICATED, records: [], refused: [] },
        }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const repointing = createEvidenceRepointing({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request: REQUEST,
      documents: [HELD_DOCUMENT],
      catalogue: CATALOGUE,
    });

    expect(repointing).toEqual({ outcome: "ok", value: { judged: "not-held" } });
  });
});
