import { assert, describe, expect, it, type Mock, vi } from "vitest";

import type {
  RecordKind,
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
import { absoluteRootOf } from "../../domain/repository/absolute-root-of.ts";
import { createCommit } from "../../domain/repository/commit.ts";
import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import type { Result } from "../../domain/result.ts";
import type { GitPort } from "../ports/git-port.ts";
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
  clauses: [],
  checks: [],
  namedBans: [],
};

const FILE = repoPathOf("hone-records/authorised-locations/claimed-type.json");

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

const DOCUMENTS: readonly RecordsDocument[] = [
  { file: FILE, document: { version: 2, records: [CARRIED] } },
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
    const unmapped = [{ kind: "file-carve-out", clause: "CD-99#unknown", file: "src/a.ts" }];
    const recordsReader = readerGiving({ outcome: "ok", value: READING });

    const reading = readHoneRecords({
      recordsReader,
      source: {
        read: vi.fn<RecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: DOCUMENTS }),
      },
      readAtBase: () => ({
        outcome: "ok",
        value: { measured: "yes", documents: DOCUMENTS, unmapped },
      }),
      catalogue: CATALOGUE,
    });

    expect({ reading, judged: recordsReader.recordsReadingOf.mock.calls }).toEqual({
      reading: { outcome: "ok", value: READING },
      judged: [
        [
          {
            documents: DOCUMENTS,
            catalogue: CATALOGUE,
            base: { measured: "yes", documents: DOCUMENTS, unmapped },
          },
        ],
      ],
    });
  });

  it("fails with the folder's failure when the working records cannot be read, reading nothing at the base", () => {
    const readAtBase = vi.fn<() => Result<RecordsAtBase, HoneRecordsFailure>>();

    const reading = readHoneRecords({
      recordsReader: readerGiving({ outcome: "ok", value: READING }),
      source: {
        read: vi.fn<RecordsSource["read"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "not-a-records-file", file: repoPathOf("hone-records/notes.md") },
        }),
      },
      readAtBase,
      catalogue: CATALOGUE,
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
    const reading = readHoneRecords({
      recordsReader: readerGiving({ outcome: "ok", value: READING }),
      source: {
        read: vi.fn<RecordsSource["read"]>().mockReturnValue({ outcome: "ok", value: DOCUMENTS }),
      },
      readAtBase: () => ({
        outcome: "failed",
        error: {
          kind: "records-folder",
          failure: { kind: "records-file-not-json", file: FILE, detail: "Unexpected end" },
        },
      }),
      catalogue: CATALOGUE,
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
    const reading = readHoneRecords({
      recordsReader: readerGiving({
        outcome: "failed",
        error: [{ kind: "document-refused", file: FILE, issues: [] }],
      }),
      source: {
        read: vi
          .fn<RecordsSource["read"]>()
          .mockReturnValue({ outcome: "ok", value: [{ file: FILE, document: [] }] }),
      },
      readAtBase: () => ({
        outcome: "ok",
        value: { measured: "no", base: { state: "not-given" } },
      }),
      catalogue: CATALOGUE,
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [{ kind: "document-refused", file: FILE, issues: [] }],
      },
    });
  });
});

describe("readRecordsAtBase", () => {
  it("reads the records and unmapped entries at the commit given", () => {
    const recordsAtCommit = createCommit("0123456789abcdef0123456789abcdef01234567");
    assert(recordsAtCommit.outcome === "ok");

    const unmapped = [{ kind: "file-carve-out", clause: "CD-99#unknown", file: "src/a.ts" }];
    const readAt = vi
      .fn<RecordsSource["readAt"]>()
      .mockReturnValue({ outcome: "ok", value: { documents: DOCUMENTS, unmapped } });

    const atBase = readRecordsAtBase({
      source: { readAt },
      recordsAt: recordsAtCommit.value,
    });

    expect({ atBase, readAt: readAt.mock.calls }).toEqual({
      atBase: { outcome: "ok", value: { measured: "yes", documents: DOCUMENTS, unmapped } },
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
          error: { kind: "git-failed", command: "git ls-tree", detail: "fatal: bad object\nmore" },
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
          gitMessage: "fatal: bad object",
        },
      },
    });
  });
});

describe("createRecordsAtBase", () => {
  it("fails with the folder's failure when a base records file cannot be read", () => {
    const atBase = createRecordsAtBase({
      read: {
        outcome: "failed",
        error: { kind: "records-file-not-json", file: FILE, detail: "Unexpected end" },
      },
      revision: "the tree the upgrade found",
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
        error: { kind: "git-failed", command: "read", detail: "EACCES" },
      },
      revision: "the tree the upgrade found",
    });

    expect(atBase).toEqual({
      outcome: "ok",
      value: {
        measured: "no",
        base: {
          state: "git-failed",
          revision: "the tree the upgrade found",
          gitMessage: "EACCES",
        },
      },
    });
  });
});

const REPO_ROOT = absoluteRootOf("/work/shop");

const DEBT_ON_A: PlacedRecord = {
  place: { file: repoPathOf("hone-records/debt/claimed-type.json"), index: 0 },
  record: {
    kind: "debt",
    symptom: CLAIMED_TYPE,
    reach: { reaches: "whole-symptom" },
    file: repoPathOf("src/a.ts"),
    holding: { held: "stated" },
  },
};

const READING_DEBT_ON_A: RecordsReading = {
  records: [DEBT_ON_A],
  refused: [],
  notes: [],
  base: { measured: "yes", placements: [] },
};

describe("readingFollowingRenames", () => {
  it("points each record on a file git saw renamed at the file's path now, and refuses it where it is held", () => {
    expect(
      readingFollowingRenames({
        reading: READING_DEBT_ON_A,
        renamed: {
          measured: "yes",
          renamed: new Map([
            [
              repoPathOf("src/moved/a.ts"),
              { basePath: repoPathOf("src/a.ts"), content: "unchanged" },
            ],
          ]),
        },
        moved: [
          {
            place: { file: repoPathOf("hone-records/debt/claimed-type.json"), index: 0 },
            file: repoPathOf("src/moved/a.ts"),
          },
        ],
      }),
    ).toEqual({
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
    expect(
      readingFollowingRenames({
        reading: READING_DEBT_ON_A,
        renamed: {
          measured: "no",
          base: { state: "git-failed", revision: "origin/main", gitMessage: "fatal: bad object" },
        },
        moved: [],
      }),
    ).toEqual({
      records: [DEBT_ON_A],
      refused: [],
      notes: [],
      base: {
        measured: "no",
        base: { state: "git-failed", revision: "origin/main", gitMessage: "fatal: bad object" },
      },
    });
  });

  it("keeps the reading's own unmeasured base when no base revision was given", () => {
    const unmeasured: RecordsReading = {
      ...READING_DEBT_ON_A,
      base: { measured: "no", base: { state: "not-given" } },
    };
    expect(
      readingFollowingRenames({
        reading: unmeasured,
        renamed: { measured: "no", base: { state: "not-given" } },
        moved: [],
      }),
    ).toEqual(unmeasured);
  });
});
