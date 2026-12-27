import { assert, describe, expect, it, type Mock, vi } from "vitest";

import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
import type {
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type { HoneRecordsFailure } from "../../domain/records/hone-records-failure.ts";
import type {
  PlacedRecord,
  RecordsAtBase,
  RecordsDocument,
  RecordsReading,
} from "../../domain/records/hone-records/hone-record.ts";
import { createCommit } from "../../domain/repository/commit.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { Result } from "../../domain/result.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import type { RecordsReader } from "../ports/records/records-reader.ts";
import type { RecordsSource } from "../ports/records/records-source.ts";
import {
  createRecordsAtBase,
  readHoneRecords,
  readingFollowingRenames,
  readRecordsAtBase,
} from "./read-hone-records.ts";

const AUTHORISED_LOCATION_KIND: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const DEBT_KIND: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const CLAIMED_TYPE: Symptom = {
  ruleSet: "hone",
  name: "claimed-type",
  title: "Claimed type",
  seen: "A cast.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
  symptoms: [CLAIMED_TYPE],
  reviewOnlyChecks: [],
  checks: [],
  namedBans: [],
};

const CONTENT = createRuleContent({
  catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: CATALOGUE }],
});

const FILE = "hone-records/authorised-locations/claimed-type.json";

const CARRIED = {
  answers: "claimed-type",
  file: "src/a.ts",
  carried: {
    kind: "authorised-location",
    clause: "CD-2#cast-expressions",
    file: "src/a.ts",
    reason: "Kept.",
  },
};

const createDocuments = (file: RepoPath): readonly RecordsDocument[] => [
  { file, document: { version: 2, records: [CARRIED] } },
];

const READING: RecordsReading = {
  records: [],
  refused: [],
  notes: [],
  base: { measured: "yes", placements: [] },
};

const readerGiving = (
  reading: ReturnType<RecordsReader["recordsReadingOf"]>,
): { readonly recordsReadingOf: Mock<RecordsReader["recordsReadingOf"]> } => ({
  recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>().mockReturnValue(reading),
});

describe("readHoneRecords", () => {
  it("judges the working records against the reading at the base it is given, with the entries it could not map", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const documents = createDocuments(file.value);
    const unmapped = [{ kind: "file-carve-out", clause: "CD-99#unknown", file: "src/a.ts" }];
    const recordsReader = readerGiving({ outcome: "ok", value: READING });

    const reading = readHoneRecords({
      recordsReader,
      source: {
        read: vi.fn<RecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: documents }),
      },
      readAtBase: () => ({
        outcome: "ok",
        value: { measured: "yes", documents, unmapped },
      }),
      content: CONTENT,
    });

    expect({ reading, judged: recordsReader.recordsReadingOf.mock.calls }).toEqual({
      reading: { outcome: "ok", value: READING },
      judged: [
        [
          {
            documents,
            content: CONTENT,
            base: { measured: "yes", documents, unmapped },
          },
        ],
      ],
    });
  });

  it("fails with the folder's failure when the working records cannot be read, reading nothing at the base", () => {
    const notes = createRepoPath("hone-records/notes.md");
    assert(notes.outcome === "ok");
    const readAtBase = vi.fn<() => Result<RecordsAtBase, HoneRecordsFailure>>();

    const reading = readHoneRecords({
      recordsReader: readerGiving({ outcome: "ok", value: READING }),
      source: {
        read: vi.fn<RecordsSource["read"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "not-a-records-file", file: notes.value },
        }),
      },
      readAtBase,
      content: CONTENT,
    });

    expect({ reading, readAtBase: readAtBase.mock.calls }).toEqual({
      reading: {
        outcome: "failed",
        error: {
          kind: "records-folder",
          failure: { kind: "not-a-records-file", file: "hone-records/notes.md" },
        },
      },
      readAtBase: [],
    });
  });

  it("fails with the failure reading at the base gave", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const documents = createDocuments(file.value);

    const reading = readHoneRecords({
      recordsReader: readerGiving({ outcome: "ok", value: READING }),
      source: {
        read: vi.fn<RecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: documents }),
      },
      readAtBase: () => ({
        outcome: "failed",
        error: {
          kind: "records-folder",
          failure: { kind: "records-file-not-json", file: file.value, detail: "Unexpected end" },
        },
      }),
      content: CONTENT,
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: {
        kind: "records-folder",
        failure: { kind: "records-file-not-json", file: FILE, detail: "Unexpected end" },
      },
    });
  });

  it("fails with each document refused", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const reading = readHoneRecords({
      recordsReader: readerGiving({
        outcome: "failed",
        error: [
          {
            kind: "document-refused",
            file: file.value,
            fields: [{ kind: "field-refused", path: ["version"], refusal: { kind: "missing" } }],
          },
        ],
      }),
      source: {
        read: vi
          .fn<RecordsSource["read"]>()
          .mockReturnValue({ outcome: "ok", value: [{ file: file.value, document: [] }] }),
      },
      readAtBase: () => ({
        outcome: "ok",
        value: { measured: "no", base: { state: "not-given" } },
      }),
      content: CONTENT,
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [
          {
            kind: "document-refused",
            file: FILE,
            fields: [{ kind: "field-refused", path: ["version"], refusal: { kind: "missing" } }],
          },
        ],
      },
    });
  });
});

describe("readRecordsAtBase", () => {
  it("reads the records and unmapped entries at the commit given", () => {
    const recordsAtCommit = createCommit("0123456789abcdef0123456789abcdef01234567");
    assert(recordsAtCommit.outcome === "ok");
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const documents = createDocuments(file.value);

    const unmapped = [{ kind: "file-carve-out", clause: "CD-99#unknown", file: "src/a.ts" }];
    const readAt = vi
      .fn<RecordsSource["readAt"]>()
      .mockReturnValue({ outcome: "ok", value: { documents, unmapped } });

    const atBase = readRecordsAtBase({
      source: { readAt },
      recordsAt: recordsAtCommit.value,
    });

    expect({ atBase, readAt: readAt.mock.calls }).toEqual({
      atBase: { outcome: "ok", value: { measured: "yes", documents, unmapped } },
      readAt: [[{ commit: "0123456789abcdef0123456789abcdef01234567" }]],
    });
  });

  it("leaves the base unmeasured, naming the commit, when git cannot read the records there", () => {
    const recordsAtCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(recordsAtCommit.outcome === "ok");

    const atBase = readRecordsAtBase({
      source: {
        readAt: vi.fn<RecordsSource["readAt"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "git-failed",
            command: "git ls-tree",
            fault: { kind: "parser-text", parser: "git", text: "fatal: bad object\nmore" },
          },
        }),
      },
      recordsAt: recordsAtCommit.value,
    });

    expect(atBase).toEqual({
      outcome: "ok",
      value: {
        measured: "no",
        base: {
          state: "git-failed",
          revision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
          failure: {
            kind: "git-failed",
            command: "git ls-tree",
            fault: { kind: "parser-text", parser: "git", text: "fatal: bad object\nmore" },
          },
        },
      },
    });
  });
});

describe("createRecordsAtBase", () => {
  it("fails with the folder's failure when a base records file cannot be read", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const atBase = createRecordsAtBase({
      read: {
        outcome: "failed",
        error: { kind: "records-file-not-json", file: file.value, detail: "Unexpected end" },
      },
      revision: "origin/main",
    });

    expect(atBase).toEqual({
      outcome: "failed",
      error: {
        kind: "records-folder",
        failure: { kind: "records-file-not-json", file: FILE, detail: "Unexpected end" },
      },
    });
  });

  it("leaves the base unmeasured, naming the revision it is given, when git fails", () => {
    const atBase = createRecordsAtBase({
      read: {
        outcome: "failed",
        error: {
          kind: "git-failed",
          command: "read",
          fault: { kind: "parser-text", parser: "git", text: "EACCES" },
        },
      },
      revision: "origin/main",
    });

    expect(atBase).toEqual({
      outcome: "ok",
      value: {
        measured: "no",
        base: {
          state: "git-failed",
          revision: "origin/main",
          failure: {
            kind: "git-failed",
            command: "read",
            fault: { kind: "parser-text", parser: "git", text: "EACCES" },
          },
        },
      },
    });
  });
});

const createDebtOnA = (request: {
  readonly recordsFile: RepoPath;
  readonly file: RepoPath;
}): PlacedRecord => ({
  place: { file: request.recordsFile, index: 0 },
  record: {
    kind: "debt",
    symptom: CLAIMED_TYPE,
    reach: { reaches: "whole-symptom" },
    file: request.file,
    holding: { held: "stated" },
  },
});

const createReadingHolding = (record: PlacedRecord): RecordsReading => ({
  records: [record],
  refused: [],
  notes: [],
  base: { measured: "yes", placements: [] },
});

describe("readingFollowingRenames", () => {
  it("points each record on a file git saw renamed at the file's path now, and refuses it where it is held", () => {
    const recordsFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(recordsFile.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const movedFile = createRepoPath("src/moved/a.ts");
    assert(movedFile.outcome === "ok");
    const debt = createDebtOnA({ recordsFile: recordsFile.value, file: file.value });

    const reading = readingFollowingRenames({
      reading: createReadingHolding(debt),
      renamed: {
        measured: "yes",
        renamed: new Map([[movedFile.value, { basePath: file.value, content: "unchanged" }]]),
      },
      moved: [{ place: { file: recordsFile.value, index: 0 }, file: movedFile.value }],
    });

    expect(reading).toEqual({
      records: [
        {
          place: { file: "hone-records/debt/claimed-type.json", index: 0 },
          record: {
            kind: "debt",
            symptom: CLAIMED_TYPE,
            reach: { reaches: "whole-symptom" },
            file: "src/moved/a.ts",
            holding: { held: "stated" },
          },
        },
      ],
      refused: [
        {
          place: { file: "hone-records/debt/claimed-type.json", index: 0 },
          refusals: [{ kind: "held-at-moved-path", movedTo: "src/moved/a.ts" }],
        },
      ],
      notes: [],
      base: { measured: "yes", placements: [] },
    });
  });

  it("follows no rename and leaves the base unmeasured, carrying git's message, when the renames are unmeasured", () => {
    const recordsFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(recordsFile.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const debt = createDebtOnA({ recordsFile: recordsFile.value, file: file.value });

    const reading = readingFollowingRenames({
      reading: createReadingHolding(debt),
      renamed: {
        measured: "no",
        base: {
          state: "git-failed",
          revision: "origin/main",
          failure: {
            kind: "git-failed",
            command: "git ls-tree",
            fault: { kind: "parser-text", parser: "git", text: "fatal: bad object\nmore" },
          },
        },
      },
      moved: [],
    });

    expect(reading).toEqual({
      records: [debt],
      refused: [],
      notes: [],
      base: {
        measured: "no",
        base: {
          state: "git-failed",
          revision: "origin/main",
          failure: {
            kind: "git-failed",
            command: "git ls-tree",
            fault: { kind: "parser-text", parser: "git", text: "fatal: bad object\nmore" },
          },
        },
      },
    });
  });

  it("keeps the reading's own unmeasured base when no base revision was given", () => {
    const recordsFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(recordsFile.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const unmeasured: RecordsReading = {
      ...createReadingHolding(createDebtOnA({ recordsFile: recordsFile.value, file: file.value })),
      base: { measured: "no", base: { state: "not-given" } },
    };

    const reading = readingFollowingRenames({
      reading: unmeasured,
      renamed: { measured: "no", base: { state: "not-given" } },
      moved: [],
    });

    expect(reading).toEqual(unmeasured);
  });
});
