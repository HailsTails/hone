import { assert, describe, expect, it, vi } from "vitest";

import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import type { RecordsDocument } from "../../domain/records/hone-records/hone-record.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import type { AuthoriseRequest } from "../ports/authorising.ts";
import type { RecordsEditor } from "../ports/records/records-editor.ts";
import type { RecordsReader } from "../ports/records/records-reader.ts";
import { createAdditionJudgement, readEditedRecords } from "./addition-judgement.ts";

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

const OTHER_FILE = "hone-records/debt/claimed-type.json";

const HELD_DOCUMENT = { document: { version: 2, records: ["held"] } } satisfies Omit<
  RecordsDocument,
  "file"
>;

const OTHER_DOCUMENT = {
  document: { version: 2, records: ["debt"] },
} satisfies Omit<RecordsDocument, "file">;

const ADDED_DOCUMENT = {
  document: { version: 2, records: ["held", "added"] },
} satisfies Omit<RecordsDocument, "file">;

const REQUEST = {
  answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  case: "gives-a-value-its-type",
  owes: "declared-not-asserted",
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
} satisfies Omit<AuthoriseRequest, "file">;

const ENTRY = {
  answers: "claimed-type",
  file: "src/adapters/webhook.ts",
  case: "gives-a-value-its-type",
  owes: "declared-not-asserted",
  whyChain: {
    whys: REQUEST.whys,
    rootCause: "The root.",
    rootEvidence: "`git grep root` shows src/root.ts:9",
    readback: "The root, therefore five.",
    owner: "capture 01a0b421",
  },
};

describe("judging a stated location against the records held", () => {
  it("judges it new when the reading refuses nothing at its place, giving the documents to write", () => {
    const webhookFile = createRepoPath("src/adapters/webhook.ts");
    assert(webhookFile.outcome === "ok");
    const otherFile = createRepoPath(OTHER_FILE);
    assert(otherFile.outcome === "ok");
    const claimedTypeFile = createRepoPath(FILE);
    assert(claimedTypeFile.outcome === "ok");

    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>().mockReturnValue({
        outcome: "ok",
        value: [{ ...ADDED_DOCUMENT, file: claimedTypeFile.value }],
      }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: claimedTypeFile.value, index: 1 }),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
        outcome: "ok",
        value: {
          records: [],
          refused: [
            {
              place: { file: claimedTypeFile.value, index: 0 },
              refusals: [{ kind: "carried-changed-since-base" }],
            },
          ],
          notes: [],
          base: { measured: "no", base: { state: "not-given" } },
        },
      }),
    };

    const judgement = createAdditionJudgement({
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: webhookFile.value },
      documents: [
        { ...HELD_DOCUMENT, file: claimedTypeFile.value },
        { ...OTHER_DOCUMENT, file: otherFile.value },
      ],
      catalogue: CATALOGUE,
    });

    expect(judgement).toEqual({
      outcome: "ok",
      value: { judged: "new", written: [{ ...ADDED_DOCUMENT, file: claimedTypeFile.value }] },
    });
    expect(recordsReader.recordsReadingOf).toHaveBeenCalledWith({
      documents: [
        { ...OTHER_DOCUMENT, file: otherFile.value },
        { ...ADDED_DOCUMENT, file: claimedTypeFile.value },
      ],
      catalogue: CATALOGUE,
      base: { measured: "no", base: { state: "not-given" } },
    });
  });

  it("judges it held when the reading refuses it only as a duplicate, naming the held place", () => {
    const webhookFile = createRepoPath("src/adapters/webhook.ts");
    assert(webhookFile.outcome === "ok");
    const claimedTypeFile = createRepoPath(FILE);
    assert(claimedTypeFile.outcome === "ok");

    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>().mockReturnValue({
        outcome: "ok",
        value: [{ ...ADDED_DOCUMENT, file: claimedTypeFile.value }],
      }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: claimedTypeFile.value, index: 1 }),
    };
    const reading = {
      records: [],
      refused: [
        {
          place: { file: claimedTypeFile.value, index: 1 },
          refusals: [{ kind: "duplicate" as const, of: { file: claimedTypeFile.value, index: 0 } }],
        },
      ],
      notes: [],
      base: { measured: "no" as const, base: { state: "not-given" as const } },
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi
        .fn<RecordsReader["recordsReadingOf"]>()
        .mockReturnValue({ outcome: "ok", value: reading }),
    };

    const judgement = createAdditionJudgement({
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: webhookFile.value },
      documents: [{ ...HELD_DOCUMENT, file: claimedTypeFile.value }],
      catalogue: CATALOGUE,
    });

    expect(judgement).toEqual({
      outcome: "ok",
      value: {
        judged: "held",
        place: { file: claimedTypeFile.value, index: 0 },
        reading,
        addition: { file: claimedTypeFile.value, entry: ENTRY },
      },
    });
  });

  it("judges it refused with every refusal at its place, a duplicate among them included", () => {
    const webhookFile = createRepoPath("src/adapters/webhook.ts");
    assert(webhookFile.outcome === "ok");
    const claimedTypeFile = createRepoPath(FILE);
    assert(claimedTypeFile.outcome === "ok");

    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>().mockReturnValue({
        outcome: "ok",
        value: [{ ...ADDED_DOCUMENT, file: claimedTypeFile.value }],
      }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: claimedTypeFile.value, index: 1 }),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
        outcome: "ok",
        value: {
          records: [],
          refused: [
            {
              place: { file: claimedTypeFile.value, index: 1 },
              refusals: [
                { kind: "duplicate", of: { file: claimedTypeFile.value, index: 0 } },
                { kind: "unknown-symptom", symptom: "claimed-type" },
              ],
            },
          ],
          notes: [],
          base: { measured: "no", base: { state: "not-given" } },
        },
      }),
    };

    const judgement = createAdditionJudgement({
      recordsReader,
      recordsEditor,
      request: { ...REQUEST, file: webhookFile.value },
      documents: [{ ...HELD_DOCUMENT, file: claimedTypeFile.value }],
      catalogue: CATALOGUE,
    });

    expect(judgement).toEqual({
      outcome: "ok",
      value: {
        judged: "refused",
        refusals: [
          { kind: "duplicate", of: { file: claimedTypeFile.value, index: 0 } },
          { kind: "unknown-symptom", symptom: "claimed-type" },
        ],
      },
    });
  });

  it("judges it refused, editing nothing, when its symptom cannot name a records file", () => {
    const webhookFile = createRepoPath("src/adapters/webhook.ts");
    assert(webhookFile.outcome === "ok");
    const authorisedLocationsFolder = createRepoPath("hone-records/authorised-locations");
    assert(authorisedLocationsFolder.outcome === "ok");

    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>(),
      placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>(),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>(),
    };

    const judgement = createAdditionJudgement({
      recordsReader,
      recordsEditor,
      request: {
        ...REQUEST,
        file: webhookFile.value,
        answers: { ruleSet: TOOL_RULE_SET, name: "Not A Name" },
      },
      documents: [],
      catalogue: CATALOGUE,
    });

    expect(judgement).toEqual({
      outcome: "ok",
      value: {
        judged: "refused",
        refusals: [
          {
            kind: "not-a-records-name",
            folder: authorisedLocationsFolder.value,
            name: "Not A Name",
          },
        ],
      },
    });
    expect(recordsEditor.documentsWithAdded).not.toHaveBeenCalled();
  });
});

describe("reading the records with edited documents in place of the files they rewrite", () => {
  it("fails with the reading's document refusals when the edited documents cannot be read", () => {
    const claimedTypeFile = createRepoPath(FILE);
    assert(claimedTypeFile.outcome === "ok");

    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
        outcome: "failed",
        error: [{ kind: "not-a-records-file", file: claimedTypeFile.value }],
      }),
    };

    const reading = readEditedRecords({
      recordsReader,
      documents: [{ ...HELD_DOCUMENT, file: claimedTypeFile.value }],
      catalogue: CATALOGUE,
      edited: [{ ...ADDED_DOCUMENT, file: claimedTypeFile.value }],
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [{ kind: "not-a-records-file", file: claimedTypeFile.value }],
      },
    });
  });
});
