import { assert, describe, expect, it } from "vitest";

import type { RecordsDocument } from "../../../domain/records/hone-records/hone-record.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import {
  documentsWithAdded,
  documentsWithRemoved,
  documentsWithRecounted,
  documentsWithRepointed,
  placeOfAddition,
  replaceRecord,
} from "./records-edit.ts";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const OTHER_FILE = "hone-records/debt/date-used-directly.json";

const FIRST = { answers: "claimed-type", file: "src/a.ts" };

const SECOND = { answers: "claimed-type#cast-expressions", file: "src/b.ts" };

const THIRD = { answers: "claimed-type", file: "src/c.ts" };

const HELD = {
  document: { version: 2, records: [FIRST, SECOND] },
} satisfies Omit<RecordsDocument, "file">;

describe("adding records to the documents hone-records holds", () => {
  it("starts a version 2 document for a file no document holds", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const additions = [{ file: debtFile.value, entry: FIRST }];

    const added = documentsWithAdded({ documents: [], additions });

    expect(added).toEqual({
      outcome: "ok",
      value: [{ file: debtFile.value, document: { version: 2, records: [FIRST] } }],
    });
  });

  it("appends to a document, keeping the records it holds as they are", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const additions = [{ file: debtFile.value, entry: THIRD }];

    const added = documentsWithAdded({ documents: [{ ...HELD, file: debtFile.value }], additions });

    expect(added).toEqual({
      outcome: "ok",
      value: [{ file: debtFile.value, document: { version: 2, records: [FIRST, SECOND, THIRD] } }],
    });
  });

  it("returns only the documents it changed, in the order it first adds to them", () => {
    const paths = everyOk({ entries: [OTHER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [otherFile, debtFile] = paths.value;

    const added = documentsWithAdded({
      documents: [{ ...HELD, file: debtFile }],
      additions: [
        { file: otherFile, entry: FIRST },
        { file: debtFile, entry: THIRD },
        { file: otherFile, entry: SECOND },
      ],
    });

    expect(added).toEqual({
      outcome: "ok",
      value: [
        { file: otherFile, document: { version: 2, records: [FIRST, SECOND] } },
        { file: debtFile, document: { version: 2, records: [FIRST, SECOND, THIRD] } },
      ],
    });
  });

  it("refuses to add to a document that is not a records document, so it never rewrites what it cannot read", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const documents = [{ file: debtFile.value, document: { records: [] } }];

    const added = documentsWithAdded({
      documents,
      additions: [{ file: debtFile.value, entry: THIRD }],
    });

    expect(added).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [{ kind: "document-refused", file: debtFile.value, issues: expect.any(Array) }],
      },
    });
  });
});

describe("where an added record would sit", () => {
  it("is the first place of a file no document holds", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const addition = { file: debtFile.value, entry: FIRST };

    const place = placeOfAddition({ documents: [], addition });

    expect(place).toEqual({ file: debtFile.value, index: 0 });
  });

  it("is the place after the records a document holds", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const addition = { file: debtFile.value, entry: THIRD };

    const place = placeOfAddition({ documents: [{ ...HELD, file: debtFile.value }], addition });

    expect(place).toEqual({ file: debtFile.value, index: 2 });
  });
});

describe("removing records from the documents hone-records holds", () => {
  it("writes the document back without the records at the places, keeping the others as they are", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const places = [{ file: debtFile.value, index: 0 }];

    const removed = documentsWithRemoved({
      documents: [{ ...HELD, file: debtFile.value }],
      places,
    });

    expect(removed).toEqual({
      outcome: "ok",
      value: {
        write: [{ file: debtFile.value, document: { version: 2, records: [SECOND] } }],
        remove: [],
      },
    });
  });

  it("removes a file whose every record is removed", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const places = [
      { file: debtFile.value, index: 1 },
      { file: debtFile.value, index: 0 },
    ];

    const removed = documentsWithRemoved({
      documents: [{ ...HELD, file: debtFile.value }],
      places,
    });

    expect(removed).toEqual({ outcome: "ok", value: { write: [], remove: [debtFile.value] } });
  });

  it("changes no document it removes nothing from", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const documents = [{ ...HELD, file: debtFile.value }];

    const removed = documentsWithRemoved({ documents, places: [] });

    expect(removed).toEqual({
      outcome: "ok",
      value: { write: [], remove: [] },
    });
  });

  it("refuses a document that is not a records document", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const documents = [{ file: debtFile.value, document: "text" }];

    const removed = documentsWithRemoved({
      documents,
      places: [{ file: debtFile.value, index: 0 }],
    });

    expect(removed).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [{ kind: "document-refused", file: debtFile.value, issues: expect.any(Array) }],
      },
    });
  });
});

describe("replacing one record in the documents hone-records holds", () => {
  it("puts the replacement at its place, keeping every other record and its order", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const documents = [
      { file: debtFile.value, document: { version: 2, records: [FIRST, SECOND] } },
    ];

    const replaced = replaceRecord({
      documents,
      replacement: { place: { file: debtFile.value, index: 0 }, entry: THIRD },
    });

    expect(replaced).toEqual({
      outcome: "ok",
      value: [{ file: debtFile.value, document: { version: 2, records: [THIRD, SECOND] } }],
    });
  });
});

describe("repointing records at the path their file moved to", () => {
  const MOVED = "src/moved/b.ts";

  it("changes only the file of each record repointed, keeping every other field and record as it was", () => {
    const paths = everyOk({ entries: [MOVED, DEBT_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [moved, debtFile] = paths.value;

    const noted = { answers: "claimed-type", file: "src/c.ts", note: "kept" };
    const documents = [{ file: debtFile, document: { version: 2, records: [FIRST, noted] } }];

    const repointed = documentsWithRepointed({
      documents,
      repointings: [{ place: { file: debtFile, index: 1 }, file: moved }],
    });

    expect(repointed).toEqual({
      outcome: "ok",
      value: [
        {
          file: debtFile,
          document: {
            version: 2,
            records: [FIRST, { answers: "claimed-type", file: MOVED, note: "kept" }],
          },
        },
      ],
    });
  });

  it("returns one document for each records file it repointed in", () => {
    const paths = everyOk({
      entries: [MOVED, OTHER_FILE, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [moved, otherFile, debtFile] = paths.value;

    const repointed = documentsWithRepointed({
      documents: [
        { ...HELD, file: debtFile },
        { file: otherFile, document: { version: 2, records: [THIRD] } },
      ],
      repointings: [
        { place: { file: otherFile, index: 0 }, file: moved },
        { place: { file: debtFile, index: 0 }, file: moved },
      ],
    });

    expect(repointed).toEqual({
      outcome: "ok",
      value: [
        {
          file: otherFile,
          document: { version: 2, records: [{ answers: "claimed-type", file: MOVED }] },
        },
        {
          file: debtFile,
          document: {
            version: 2,
            records: [{ answers: "claimed-type", file: MOVED }, SECOND],
          },
        },
      ],
    });
  });

  it("refuses to repoint in a document that is not a records document, so it never rewrites what it cannot read", () => {
    const paths = everyOk({ entries: [MOVED, DEBT_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [moved, debtFile] = paths.value;

    const documents = [{ file: debtFile, document: { records: [FIRST] } }];

    const repointed = documentsWithRepointed({
      documents,
      repointings: [{ place: { file: debtFile, index: 0 }, file: moved }],
    });

    expect(repointed).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [
          {
            kind: "document-refused",
            file: debtFile,
            issues: [{ path: ["version"], message: expect.any(String) }],
          },
        ],
      },
    });
  });

  it("refuses to repoint an entry it cannot read as fields, naming its place, rather than leave it pointing at the old path", () => {
    const paths = everyOk({ entries: [MOVED, DEBT_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [moved, debtFile] = paths.value;

    const documents = [{ file: debtFile, document: { version: 2, records: [FIRST, "debt"] } }];

    const repointed = documentsWithRepointed({
      documents,
      repointings: [{ place: { file: debtFile, index: 1 }, file: moved }],
    });

    expect(repointed).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [
          {
            kind: "document-refused",
            file: debtFile,
            issues: [{ path: ["records", 1], message: expect.any(String) }],
          },
        ],
      },
    });
  });
});

describe("recounting debt in the documents hone-records holds", () => {
  it("writes the count on the record at each place, keeping its other fields and the rest as they are", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const counted = { ...SECOND, findings: 3, note: "kept" };
    const documents = [
      { file: debtFile.value, document: { version: 2, records: [FIRST, counted] } },
    ];

    const recounted = documentsWithRecounted({
      documents,
      recounts: [{ place: { file: debtFile.value, index: 1 }, findings: 1 }],
    });

    expect(recounted).toEqual({
      outcome: "ok",
      value: [
        {
          file: debtFile.value,
          document: { version: 2, records: [FIRST, { ...SECOND, findings: 1, note: "kept" }] },
        },
      ],
    });
  });

  it("writes only the documents that hold a recounted place", () => {
    const paths = everyOk({ entries: [OTHER_FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [otherFile, debtFile] = paths.value;

    const documents = [
      { ...HELD, file: debtFile },
      { file: otherFile, document: { version: 2, records: [THIRD] } },
    ];

    const recounted = documentsWithRecounted({
      documents,
      recounts: [{ place: { file: debtFile, index: 0 }, findings: 0 }],
    });

    expect(recounted).toEqual({
      outcome: "ok",
      value: [
        {
          file: debtFile,
          document: { version: 2, records: [{ ...FIRST, findings: 0 }, SECOND] },
        },
      ],
    });
  });

  it("refuses to recount an entry it cannot read as fields, naming its place, rather than leave it as it was", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const documents = [
      { file: debtFile.value, document: { version: 2, records: [FIRST, "debt"] } },
    ];

    const recounted = documentsWithRecounted({
      documents,
      recounts: [{ place: { file: debtFile.value, index: 1 }, findings: 1 }],
    });

    expect(recounted).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [
          {
            kind: "document-refused",
            file: debtFile.value,
            issues: [{ path: ["records", 1], message: expect.any(String) }],
          },
        ],
      },
    });
  });
});
