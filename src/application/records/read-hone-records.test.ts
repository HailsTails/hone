import { assert, describe, expect, it, type Mock, vi } from "vitest";

import type {
  RecordKind,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type {
  PlacedRecord,
  RecordsDocument,
  RecordsReading,
} from "../../domain/records/hone-records/hone-record.ts";
import { absoluteRootOf } from "../../domain/repository/absolute-root-of.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { GitPort } from "../ports/git-port.ts";
import type { RecordsReader } from "../ports/records/records-reader.ts";
import type { RecordsSource } from "../ports/records/records-source.ts";
import { readHoneRecords, readingFollowingRenames } from "./read-hone-records.ts";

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
  clauses: [],
  checks: [],
  namedBans: [],
};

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

const createDocuments = (paths: { readonly file: RepoPath }) => {
  const documents: readonly RecordsDocument[] = [
    { file: paths.file, document: { version: 2, records: [CARRIED] } },
  ];
  return documents;
};

const sourceOf = (request: {
  readonly read: RecordsSource["read"];
  readonly readAt: RecordsSource["readAt"];
}): RecordsSource => request;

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
  it("judges carried records unjudged when no base revision is given, and reads nothing at a base", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const documents = createDocuments({ file: file.value });

    const readAt = vi.fn<RecordsSource["readAt"]>();
    const recordsReader = readerGiving({ outcome: "ok", value: READING });
    const reading = readHoneRecords({
      recordsReader,
      source: sourceOf({
        read: vi.fn<RecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: documents }),
        readAt,
      }),
      catalogue: CATALOGUE,
      baseRevision: undefined,
    });
    expect({
      reading,
      readAt: readAt.mock.calls,
      judged: recordsReader.recordsReadingOf.mock.calls,
    }).toEqual({
      reading: { outcome: "ok", value: READING },
      readAt: [],
      judged: [
        [
          {
            documents,
            catalogue: CATALOGUE,
            base: { measured: "no", base: { state: "not-given" } },
          },
        ],
      ],
    });
  });

  it("judges carried records against the records the base revision holds and the entries it could not map", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const documents = createDocuments({ file: file.value });

    const unmapped = [{ kind: "file-carve-out", clause: "CD-99#unknown", file: "src/a.ts" }];
    const readAt = vi
      .fn<RecordsSource["readAt"]>()
      .mockReturnValue({ outcome: "ok", value: { documents, unmapped } });
    const recordsReader = readerGiving({ outcome: "ok", value: READING });
    const reading = readHoneRecords({
      recordsReader,
      source: sourceOf({
        read: vi.fn<RecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: documents }),
        readAt,
      }),
      catalogue: CATALOGUE,
      baseRevision: "origin/main",
    });
    expect({
      reading,
      readAt: readAt.mock.calls,
      judged: recordsReader.recordsReadingOf.mock.calls,
    }).toEqual({
      reading: { outcome: "ok", value: READING },
      readAt: [[{ revision: "origin/main" }]],
      judged: [
        [
          {
            documents,
            catalogue: CATALOGUE,
            base: { measured: "yes", documents, unmapped },
          },
        ],
      ],
    });
  });

  it("judges carried records unjudged when git cannot read the base revision", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const documents = createDocuments({ file: file.value });

    const recordsReader = readerGiving({ outcome: "ok", value: READING });
    const reading = readHoneRecords({
      recordsReader,
      source: sourceOf({
        read: vi.fn<RecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: documents }),
        readAt: vi.fn<RecordsSource["readAt"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "git-failed",
            command: "git ls-tree",
            detail: "fatal: bad revision\nmore",
          },
        }),
      }),
      catalogue: CATALOGUE,
      baseRevision: "nowhere",
    });
    expect({ reading, judged: recordsReader.recordsReadingOf.mock.calls }).toEqual({
      reading: { outcome: "ok", value: READING },
      judged: [
        [
          {
            documents,
            catalogue: CATALOGUE,
            base: {
              measured: "no",
              base: { state: "git-failed", revision: "nowhere", gitMessage: "fatal: bad revision" },
            },
          },
        ],
      ],
    });
  });

  it("fails with the folder's failure when the working records cannot be read", () => {
    const notesMd = createRepoPath("hone-records/notes.md");
    assert(notesMd.outcome === "ok");

    const honeRecords = readHoneRecords({
      recordsReader: readerGiving({ outcome: "ok", value: READING }),
      source: sourceOf({
        read: vi.fn<RecordsSource["read"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "not-a-records-file", file: notesMd.value },
        }),
        readAt: vi.fn<RecordsSource["readAt"]>(),
      }),
      catalogue: CATALOGUE,
      baseRevision: undefined,
    });

    expect(honeRecords).toEqual({
      outcome: "failed",
      error: {
        kind: "records-folder",
        failure: { kind: "not-a-records-file", file: "hone-records/notes.md" },
      },
    });
  });

  it("fails with the folder's failure when a base records file cannot be read", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const documents = createDocuments({ file: filePath.value });

    const honeRecords = readHoneRecords({
      recordsReader: readerGiving({ outcome: "ok", value: READING }),
      source: sourceOf({
        read: vi.fn<RecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: documents }),
        readAt: vi.fn<RecordsSource["readAt"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "records-file-not-json",
            file: filePath.value,
            detail: "Unexpected end",
          },
        }),
      }),
      catalogue: CATALOGUE,
      baseRevision: "origin/main",
    });

    expect(honeRecords).toEqual({
      outcome: "failed",
      error: {
        kind: "records-folder",
        failure: { kind: "records-file-not-json", file: filePath.value, detail: "Unexpected end" },
      },
    });
  });

  it("fails with each document refused", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");

    const honeRecords = readHoneRecords({
      recordsReader: readerGiving({
        outcome: "failed",
        error: [{ kind: "document-refused", file: filePath.value, issues: [] }],
      }),
      source: sourceOf({
        read: vi
          .fn<RecordsSource["read"]>()
          .mockReturnValue({ outcome: "ok", value: [{ file: filePath.value, document: [] }] }),
        readAt: vi.fn<RecordsSource["readAt"]>(),
      }),
      catalogue: CATALOGUE,
      baseRevision: undefined,
    });

    expect(honeRecords).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [{ kind: "document-refused", file: filePath.value, issues: [] }],
      },
    });
  });
});

const REPO_ROOT = absoluteRootOf("/work/shop");

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const SRC_A = "src/a.ts";

const createDebtOnA = (paths: { readonly debtFile: RepoPath; readonly srcA: RepoPath }) => {
  const debtOnA: PlacedRecord = {
    place: { file: paths.debtFile, index: 0 },
    record: {
      kind: "debt",
      symptom: CLAIMED_TYPE,
      reach: { reaches: "whole-symptom" },
      file: paths.srcA,
      holding: { held: "stated" },
    },
  };
  const readingDebtOnA: RecordsReading = {
    records: [debtOnA],
    refused: [],
    notes: [],
    base: { measured: "yes", placements: [] },
  };
  return { debtOnA, readingDebtOnA };
};

describe("readingFollowingRenames", () => {
  it("points each record on a file git saw renamed at the file's path now, and refuses it where it is held", () => {
    const paths = everyOk({
      entries: ["src/moved/a.ts", "src/a.ts", "hone-records/debt/claimed-type.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [movedATs, srcATs, claimedTypeJson] = paths.value;

    const reading = createDebtOnA({ debtFile: claimedTypeJson, srcA: srcATs });

    const followed = readingFollowingRenames({
      reading: reading.readingDebtOnA,
      renamed: {
        measured: "yes",
        renamed: new Map([[movedATs, { basePath: srcATs, content: "unchanged" }]]),
      },
      moved: [
        {
          place: { file: claimedTypeJson, index: 0 },
          file: movedATs,
        },
      ],
    });

    expect(followed).toEqual({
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
    const paths = everyOk({
      entries: [DEBT_FILE, SRC_A] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [debtFile, srcA] = paths.value;

    const reading = createDebtOnA({ debtFile, srcA });

    const followed = readingFollowingRenames({
      reading: reading.readingDebtOnA,
      renamed: {
        measured: "no",
        base: { state: "git-failed", revision: "origin/main", gitMessage: "fatal: bad object" },
      },
      moved: [],
    });

    expect(followed).toEqual({
      records: [reading.debtOnA],
      refused: [],
      notes: [],
      base: {
        measured: "no",
        base: { state: "git-failed", revision: "origin/main", gitMessage: "fatal: bad object" },
      },
    });
  });

  it("keeps the reading's own unmeasured base when no base revision was given", () => {
    const paths = everyOk({
      entries: [DEBT_FILE, SRC_A] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [debtFile, srcA] = paths.value;

    const reading = createDebtOnA({ debtFile, srcA });

    const unmeasured: RecordsReading = {
      ...reading.readingDebtOnA,
      base: { measured: "no", base: { state: "not-given" } },
    };
    const followed = readingFollowingRenames({
      reading: unmeasured,
      renamed: { measured: "no", base: { state: "not-given" } },
      moved: [],
    });

    expect(followed).toEqual(unmeasured);
  });
});
