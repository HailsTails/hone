import { assert, describe, expect, it, vi } from "vitest";

import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import type { RecordsDocument } from "../../domain/records/hone-records/hone-record.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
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
  reviewOnlyChecks: [],
  checks: [],
  namedBans: [],
};

const CONTENT = createRuleContent({
  catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: CATALOGUE }],
});

const FILE = "hone-records/authorised-locations/claimed-type.json";

const WEBHOOK = "src/adapters/webhook.ts";

const WHYS = [
  { why: "Why one?", because: "Because one.", evidence: "src/one.ts:1" },
  { why: "Why two?", because: "Because two.", evidence: "src/two.ts:2" },
  { why: "Why three?", because: "Because three.", evidence: "src/three.ts:3" },
  { why: "Why four?", because: "Because four.", evidence: "src/four.ts:4" },
  { why: "Why five?", because: "Because five.", evidence: "src/five.ts:5" },
];

const createDocument = (request: {
  readonly file: RepoPath;
  readonly records: readonly string[];
}): RecordsDocument => ({
  file: request.file,
  document: { version: 2, records: request.records },
});

const createRequest = (file: RepoPath): AuthoriseRequest => ({
  answers: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  file,
  case: "gives-a-value-its-type",
  owes: "declared-not-asserted",
  whys: WHYS,
  rootCause: "The root.",
  rootEvidence: "`git grep root` shows src/root.ts:9",
  readback: "The root, therefore five.",
  owner: "capture 01a0b421",
});

const ENTRY = {
  answers: "claimed-type",
  file: "src/adapters/webhook.ts",
  case: "gives-a-value-its-type",
  owes: "declared-not-asserted",
  whyChain: {
    whys: WHYS,
    rootCause: "The root.",
    rootEvidence: "`git grep root` shows src/root.ts:9",
    readback: "The root, therefore five.",
    owner: "capture 01a0b421",
  },
};

describe("judging a stated location against the records held", () => {
  it("judges it new when the reading refuses nothing at its place, giving the documents to write", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const otherFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(otherFile.outcome === "ok");
    const webhook = createRepoPath(WEBHOOK);
    assert(webhook.outcome === "ok");
    const heldDocument = createDocument({ file: file.value, records: ["held"] });
    const otherDocument = createDocument({ file: otherFile.value, records: ["debt"] });
    const addedDocument = createDocument({ file: file.value, records: ["held", "added"] });
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [addedDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: file.value, index: 1 }),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
        outcome: "ok",
        value: {
          records: [],
          refused: [
            {
              place: { file: file.value, index: 0 },
              refusals: [{ kind: "carried-changed-since-base" }],
            },
          ],
          notes: [],
          base: { measured: "no", base: { state: "not-given" } },
        },
      }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const judgement = createAdditionJudgement({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request: createRequest(webhook.value),
      documents: [heldDocument, otherDocument],
      content: CONTENT,
    });

    expect(judgement).toEqual({
      outcome: "ok",
      value: { judged: "new", written: [addedDocument] },
    });
    expect(recordsReader.recordsReadingOf).toHaveBeenCalledWith({
      documents: [otherDocument, addedDocument],
      content: CONTENT,
      base: { measured: "no", base: { state: "not-given" } },
    });
  });

  it("judges it held when the reading refuses it only as a duplicate, naming the held place", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const webhook = createRepoPath(WEBHOOK);
    assert(webhook.outcome === "ok");
    const heldDocument = createDocument({ file: file.value, records: ["held"] });
    const addedDocument = createDocument({ file: file.value, records: ["held", "added"] });
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [addedDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: file.value, index: 1 }),
    };
    const reading = {
      records: [],
      refused: [
        {
          place: { file: file.value, index: 1 },
          refusals: [{ kind: "duplicate" as const, of: { file: file.value, index: 0 } }],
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
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const judgement = createAdditionJudgement({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request: createRequest(webhook.value),
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(judgement).toEqual({
      outcome: "ok",
      value: {
        judged: "held",
        place: { file: file.value, index: 0 },
        reading,
        addition: { file: file.value, entry: ENTRY },
      },
    });
  });

  it("judges it refused with every refusal at its place, a duplicate among them included", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const webhook = createRepoPath(WEBHOOK);
    assert(webhook.outcome === "ok");
    const heldDocument = createDocument({ file: file.value, records: ["held"] });
    const addedDocument = createDocument({ file: file.value, records: ["held", "added"] });
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [addedDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: file.value, index: 1 }),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
        outcome: "ok",
        value: {
          records: [],
          refused: [
            {
              place: { file: file.value, index: 1 },
              refusals: [
                { kind: "duplicate", of: { file: file.value, index: 0 } },
                { kind: "unknown-symptom", symptom: "claimed-type" },
              ],
            },
          ],
          notes: [],
          base: { measured: "no", base: { state: "not-given" } },
        },
      }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const judgement = createAdditionJudgement({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request: createRequest(webhook.value),
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(judgement).toEqual({
      outcome: "ok",
      value: {
        judged: "refused",
        refusals: [
          { kind: "duplicate", of: { file: file.value, index: 0 } },
          { kind: "unknown-symptom", symptom: "claimed-type" },
        ],
      },
    });
  });

  it("files the addition under the records folder it is given", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const webhook = createRepoPath(WEBHOOK);
    assert(webhook.outcome === "ok");
    const heldDocument = createDocument({ file: file.value, records: ["held"] });
    const addedDocument = createDocument({ file: file.value, records: ["held", "added"] });
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi
        .fn<RecordsEditor["documentsWithAdded"]>()
        .mockReturnValue({ outcome: "ok", value: [addedDocument] }),
      placeOfAddition: vi
        .fn<RecordsEditor["placeOfAddition"]>()
        .mockReturnValue({ file: file.value, index: 1 }),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
        outcome: "ok",
        value: {
          records: [],
          refused: [],
          notes: [],
          base: { measured: "no", base: { state: "not-given" } },
        },
      }),
    };
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");

    const judgement = createAdditionJudgement({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request: createRequest(webhook.value),
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(judgement.outcome).toBe("ok");
    expect(recordsEditor.documentsWithAdded).toHaveBeenCalledWith({
      documents: [heldDocument],
      additions: [
        {
          file: "config/records/authorised-locations/claimed-type.json",
          entry: ENTRY,
        },
      ],
    });
  });

  it("judges it refused, editing nothing, when its symptom cannot name a records file", () => {
    const webhook = createRepoPath(WEBHOOK);
    assert(webhook.outcome === "ok");
    const request = {
      ...createRequest(webhook.value),
      answers: { ruleSet: TOOL_RULE_SET, name: "Not A Name" },
    };
    const recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition"> = {
      documentsWithAdded: vi.fn<RecordsEditor["documentsWithAdded"]>(),
      placeOfAddition: vi.fn<RecordsEditor["placeOfAddition"]>(),
    };
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>(),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const judgement = createAdditionJudgement({
      recordsFolder: recordsFolder.value,
      recordsReader,
      recordsEditor,
      request,
      documents: [],
      content: CONTENT,
    });

    expect(judgement).toEqual({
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
});

describe("reading the records with edited documents in place of the files they rewrite", () => {
  it("fails with the reading's document refusals when the edited documents cannot be read", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const heldDocument = createDocument({ file: file.value, records: ["held"] });
    const addedDocument = createDocument({ file: file.value, records: ["held", "added"] });
    const recordsReader: Pick<RecordsReader, "recordsReadingOf"> = {
      recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue({
        outcome: "failed",
        error: [{ kind: "not-a-records-file", file: file.value }],
      }),
    };

    const reading = readEditedRecords({
      recordsReader,
      documents: [heldDocument],
      content: CONTENT,
      edited: [addedDocument],
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [{ kind: "not-a-records-file", file: file.value }],
      },
    });
  });
});
