import { assert, describe, expect, it, vi } from "vitest";

import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import type { RecordsReading } from "../../domain/records/hone-records/hone-record.ts";
import type {
  NewAuthorisedLocation,
  RecordsDocument,
} from "../../domain/records/hone-records/records-edit.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../domain/repository/repo-paths.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/rule-set-facts.ts";
import type { AuthoriseRequest } from "../ports/authorising.ts";
import type { HeldRecords } from "../ports/records/records-source.ts";
import {
  createAdditionJudgement,
  type ReadRecords,
  readEditedRecords,
} from "./addition-judgement.ts";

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

const createHeldDocument = (file: RepoPath): RecordsDocument => ({
  file,
  entries: [{ kind: "read", place: { file, index: 0 } }],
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

const ADDED_LOCATION = {
  kind: "authorised-location",
  answers: "claimed-type",
  case: "gives-a-value-its-type",
  owes: "declared-not-asserted",
  whyChain: {
    whys: WHYS,
    rootCause: "The root.",
    rootEvidence: "`git grep root` shows src/root.ts:9",
    readback: "The root, therefore five.",
    owner: "capture 01a0b421",
  },
} satisfies Omit<NewAuthorisedLocation, "file">;

describe("judging a stated location against the records held", () => {
  it("judges it new when the reading refuses nothing at its place, giving the documents to write", () => {
    const paths = {
      file: FILE,
      otherFile: "hone-records/debt/claimed-type.json",
      webhook: WEBHOOK,
    };
    assert(areRepoPaths(paths));
    const { file, otherFile, webhook } = paths;
    const heldDocument = createHeldDocument(file);
    const otherDocument = createHeldDocument(otherFile);
    const addedDocument: RecordsDocument = {
      file,
      entries: [
        { kind: "read", place: { file, index: 0 } },
        { kind: "added", record: { ...ADDED_LOCATION, file: webhook } },
      ],
    };
    const reading: RecordsReading = {
      records: [],
      refused: [{ place: { file, index: 0 }, refusals: [{ kind: "carried-changed-since-base" }] }],
      notes: [],
      base: { measured: "no", base: { state: "not-given" } },
    };
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi
        .fn<HeldRecords["mapDocumentsToReading"]>()
        .mockReturnValue({ outcome: "ok", value: reading }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const judgement = createAdditionJudgement({
      recordsFolder: recordsFolder.value,
      records,
      request: createRequest(webhook),
      documents: [heldDocument, otherDocument],
      content: CONTENT,
    });

    expect(judgement).toEqual({
      outcome: "ok",
      value: {
        judged: "new",
        written: [addedDocument],
        reading,
        addition: { file, record: { ...ADDED_LOCATION, file: webhook } },
      },
    });
    expect(records.mapDocumentsToReading).toHaveBeenCalledWith({
      documents: [otherDocument, addedDocument],
      content: CONTENT,
      base: { measured: "no", base: { state: "not-given" } },
    });
  });

  it("judges it held when the reading refuses it only as a duplicate, naming the held place", () => {
    const paths = { file: FILE, webhook: WEBHOOK };
    assert(areRepoPaths(paths));
    const { file, webhook } = paths;
    const heldDocument = createHeldDocument(file);
    const reading: RecordsReading = {
      records: [],
      refused: [
        {
          place: { file, index: 1 },
          refusals: [{ kind: "duplicate", of: { file, index: 0 } }],
        },
      ],
      notes: [],
      base: { measured: "no", base: { state: "not-given" } },
    };
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi
        .fn<HeldRecords["mapDocumentsToReading"]>()
        .mockReturnValue({ outcome: "ok", value: reading }),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const judgement = createAdditionJudgement({
      recordsFolder: recordsFolder.value,
      records,
      request: createRequest(webhook),
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(judgement).toEqual({
      outcome: "ok",
      value: {
        judged: "held",
        place: { file, index: 0 },
        reading,
        addition: { file, record: { ...ADDED_LOCATION, file: webhook } },
      },
    });
  });

  it("judges it refused with every refusal at its place, a duplicate among them included", () => {
    const paths = { file: FILE, webhook: WEBHOOK };
    assert(areRepoPaths(paths));
    const { file, webhook } = paths;
    const heldDocument = createHeldDocument(file);
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi.fn<HeldRecords["mapDocumentsToReading"]>().mockReturnValue({
        outcome: "ok",
        value: {
          records: [],
          refused: [
            {
              place: { file, index: 1 },
              refusals: [
                { kind: "duplicate", of: { file, index: 0 } },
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
      records,
      request: createRequest(webhook),
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(judgement).toEqual({
      outcome: "ok",
      value: {
        judged: "refused",
        refusals: [
          { kind: "duplicate", of: { file, index: 0 } },
          { kind: "unknown-symptom", symptom: "claimed-type" },
        ],
      },
    });
  });

  it("files the addition under the records folder it is given", () => {
    const paths = {
      file: FILE,
      configFile: "config/records/authorised-locations/claimed-type.json",
      webhook: WEBHOOK,
    };
    assert(areRepoPaths(paths));
    const { file, configFile, webhook } = paths;
    const heldDocument = createHeldDocument(file);
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi.fn<HeldRecords["mapDocumentsToReading"]>().mockReturnValue({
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
      records,
      request: createRequest(webhook),
      documents: [heldDocument],
      content: CONTENT,
    });

    expect(judgement.outcome).toBe("ok");
    expect(records.mapDocumentsToReading).toHaveBeenCalledWith({
      documents: [
        heldDocument,
        {
          file: configFile,
          entries: [{ kind: "added", record: { ...ADDED_LOCATION, file: webhook } }],
        },
      ],
      content: CONTENT,
      base: { measured: "no", base: { state: "not-given" } },
    });
  });

  it("judges it refused, editing nothing, when its symptom cannot name a records file", () => {
    const webhook = createRepoPath(WEBHOOK);
    assert(webhook.outcome === "ok");
    const request = {
      ...createRequest(webhook.value),
      answers: { ruleSet: TOOL_RULE_SET, name: "Not A Name" },
    };
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi.fn<HeldRecords["mapDocumentsToReading"]>(),
    };
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const judgement = createAdditionJudgement({
      recordsFolder: recordsFolder.value,
      records,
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
    expect(records.mapDocumentsToReading).not.toHaveBeenCalled();
  });
});

describe("reading the records with edited documents in place of the files they rewrite", () => {
  it("fails with the reading's document refusals when the edited documents cannot be read", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const heldDocument = createHeldDocument(file.value);
    const addedDocument: RecordsDocument = {
      file: file.value,
      entries: [
        { kind: "read", place: { file: file.value, index: 0 } },
        { kind: "read", place: { file: file.value, index: 1 } },
      ],
    };
    const records: ReadRecords["records"] = {
      mapDocumentsToReading: vi.fn<HeldRecords["mapDocumentsToReading"]>().mockReturnValue({
        outcome: "failed",
        error: [{ kind: "not-a-records-file", file: file.value }],
      }),
    };

    const reading = readEditedRecords({
      records,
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
