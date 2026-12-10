import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import {
  documentsWithAdded,
  documentsWithRemoved,
  mapRecountsToDocuments,
  documentsWithRepointed,
  placeOfAddition,
  replaceRecord,
} from "./records-edit.ts";

const DEBT_FILE = repoPathOf("hone-records/debt/claimed-type.json");

const OTHER_FILE = repoPathOf("hone-records/debt/date-used-directly.json");

const FIRST = { answers: "claimed-type", file: "src/a.ts" };

const SECOND = { answers: "claimed-type#cast-expressions", file: "src/b.ts" };

const THIRD = { answers: "claimed-type", file: "src/c.ts" };

const HELD = { file: DEBT_FILE, document: { version: 2, records: [FIRST, SECOND] } };

describe("adding records to the documents hone-records holds", () => {
  it("starts a version 2 document for a file no document holds", () => {
    const additions = [{ file: DEBT_FILE, entry: FIRST }];

    const added = documentsWithAdded({ documents: [], additions });

    expect(added).toEqual({
      outcome: "ok",
      value: [{ file: DEBT_FILE, document: { version: 2, records: [FIRST] } }],
    });
  });

  it("appends to a document, keeping the records it holds as they are", () => {
    const additions = [{ file: DEBT_FILE, entry: THIRD }];

    const added = documentsWithAdded({ documents: [HELD], additions });

    expect(added).toEqual({
      outcome: "ok",
      value: [{ file: DEBT_FILE, document: { version: 2, records: [FIRST, SECOND, THIRD] } }],
    });
  });

  it("returns only the documents it changed, in the order it first adds to them", () => {
    const added = documentsWithAdded({
      documents: [HELD],
      additions: [
        { file: OTHER_FILE, entry: FIRST },
        { file: DEBT_FILE, entry: THIRD },
        { file: OTHER_FILE, entry: SECOND },
      ],
    });

    expect(added).toEqual({
      outcome: "ok",
      value: [
        { file: OTHER_FILE, document: { version: 2, records: [FIRST, SECOND] } },
        { file: DEBT_FILE, document: { version: 2, records: [FIRST, SECOND, THIRD] } },
      ],
    });
  });

  it("refuses to add to a document that is not a records document, so it never rewrites what it cannot read", () => {
    const documents = [{ file: DEBT_FILE, document: { records: [] } }];

    const added = documentsWithAdded({ documents, additions: [{ file: DEBT_FILE, entry: THIRD }] });

    expect(added).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [{ kind: "document-refused", file: DEBT_FILE, issues: expect.any(Array) }],
      },
    });
  });
});

describe("where an added record would sit", () => {
  it("is the first place of a file no document holds", () => {
    const addition = { file: DEBT_FILE, entry: FIRST };

    const place = placeOfAddition({ documents: [], addition });

    expect(place).toEqual({ file: DEBT_FILE, index: 0 });
  });

  it("is the place after the records a document holds", () => {
    const addition = { file: DEBT_FILE, entry: THIRD };

    const place = placeOfAddition({ documents: [HELD], addition });

    expect(place).toEqual({ file: DEBT_FILE, index: 2 });
  });
});

describe("removing records from the documents hone-records holds", () => {
  it("writes the document back without the records at the places, keeping the others as they are", () => {
    const places = [{ file: DEBT_FILE, index: 0 }];

    const removed = documentsWithRemoved({ documents: [HELD], places });

    expect(removed).toEqual({
      outcome: "ok",
      value: {
        write: [{ file: DEBT_FILE, document: { version: 2, records: [SECOND] } }],
        remove: [],
      },
    });
  });

  it("removes a file whose every record is removed", () => {
    const places = [
      { file: DEBT_FILE, index: 1 },
      { file: DEBT_FILE, index: 0 },
    ];

    const removed = documentsWithRemoved({ documents: [HELD], places });

    expect(removed).toEqual({ outcome: "ok", value: { write: [], remove: [DEBT_FILE] } });
  });

  it("changes no document it removes nothing from", () => {
    const documents = [HELD];

    const removed = documentsWithRemoved({ documents, places: [] });

    expect(removed).toEqual({
      outcome: "ok",
      value: { write: [], remove: [] },
    });
  });

  it("refuses a document that is not a records document", () => {
    const documents = [{ file: DEBT_FILE, document: "text" }];

    const removed = documentsWithRemoved({ documents, places: [{ file: DEBT_FILE, index: 0 }] });

    expect(removed).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [{ kind: "document-refused", file: DEBT_FILE, issues: expect.any(Array) }],
      },
    });
  });
});

describe("replacing one record in the documents hone-records holds", () => {
  it("puts the replacement at its place, keeping every other record and its order", () => {
    const documents = [{ file: DEBT_FILE, document: { version: 2, records: [FIRST, SECOND] } }];

    const replaced = replaceRecord({
      documents,
      replacement: { place: { file: DEBT_FILE, index: 0 }, entry: THIRD },
    });

    expect(replaced).toEqual({
      outcome: "ok",
      value: [{ file: DEBT_FILE, document: { version: 2, records: [THIRD, SECOND] } }],
    });
  });
});

describe("repointing records at the path their file moved to", () => {
  const MOVED = repoPathOf("src/moved/b.ts");

  it("changes only the file of each record repointed, keeping every other field and record as it was", () => {
    const noted = { answers: "claimed-type", file: "src/c.ts", note: "kept" };
    const documents = [{ file: DEBT_FILE, document: { version: 2, records: [FIRST, noted] } }];

    const repointed = documentsWithRepointed({
      documents,
      repointings: [{ place: { file: DEBT_FILE, index: 1 }, file: MOVED }],
    });

    expect(repointed).toEqual({
      outcome: "ok",
      value: [
        {
          file: DEBT_FILE,
          document: {
            version: 2,
            records: [FIRST, { answers: "claimed-type", file: MOVED, note: "kept" }],
          },
        },
      ],
    });
  });

  it("drops a held key an earlier Hone wrote on a record it repoints", () => {
    const counted = { answers: "claimed-type", file: "src/c.ts", findings: 2, held: 1 };
    const documents = [{ file: DEBT_FILE, document: { version: 2, records: [counted] } }];

    const repointed = documentsWithRepointed({
      documents,
      repointings: [{ place: { file: DEBT_FILE, index: 0 }, file: MOVED }],
    });

    expect(repointed).toEqual({
      outcome: "ok",
      value: [
        {
          file: DEBT_FILE,
          document: {
            version: 2,
            records: [{ answers: "claimed-type", file: MOVED, findings: 2 }],
          },
        },
      ],
    });
  });

  it("returns one document for each records file it repointed in", () => {
    const repointed = documentsWithRepointed({
      documents: [HELD, { file: OTHER_FILE, document: { version: 2, records: [THIRD] } }],
      repointings: [
        { place: { file: OTHER_FILE, index: 0 }, file: MOVED },
        { place: { file: DEBT_FILE, index: 0 }, file: MOVED },
      ],
    });

    expect(repointed).toEqual({
      outcome: "ok",
      value: [
        {
          file: OTHER_FILE,
          document: { version: 2, records: [{ answers: "claimed-type", file: MOVED }] },
        },
        {
          file: DEBT_FILE,
          document: {
            version: 2,
            records: [{ answers: "claimed-type", file: MOVED }, SECOND],
          },
        },
      ],
    });
  });

  it("refuses to repoint in a document that is not a records document, so it never rewrites what it cannot read", () => {
    const documents = [{ file: DEBT_FILE, document: { records: [FIRST] } }];

    const repointed = documentsWithRepointed({
      documents,
      repointings: [{ place: { file: DEBT_FILE, index: 0 }, file: MOVED }],
    });

    expect(repointed).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [
          {
            kind: "document-refused",
            file: DEBT_FILE,
            issues: [{ path: ["version"], message: expect.any(String) }],
          },
        ],
      },
    });
  });

  it("refuses to repoint an entry it cannot read as fields, naming its place, rather than leave it pointing at the old path", () => {
    const documents = [{ file: DEBT_FILE, document: { version: 2, records: [FIRST, "debt"] } }];

    const repointed = documentsWithRepointed({
      documents,
      repointings: [{ place: { file: DEBT_FILE, index: 1 }, file: MOVED }],
    });

    expect(repointed).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [
          {
            kind: "document-refused",
            file: DEBT_FILE,
            issues: [{ path: ["records", 1], message: expect.any(String) }],
          },
        ],
      },
    });
  });
});

describe("recounting debt in the documents hone-records holds", () => {
  it("writes the count on the record at each place, keeping its other fields and the rest as they are", () => {
    const counted = { ...SECOND, findings: 3, note: "kept" };
    const documents = [{ file: DEBT_FILE, document: { version: 2, records: [FIRST, counted] } }];

    const recounted = mapRecountsToDocuments({
      documents,
      recounts: [{ place: { file: DEBT_FILE, index: 1 }, findings: 1 }],
    });

    expect(recounted).toEqual({
      outcome: "ok",
      value: [
        {
          file: DEBT_FILE,
          document: { version: 2, records: [FIRST, { ...SECOND, findings: 1, note: "kept" }] },
        },
      ],
    });
  });

  it.each([
    {
      recorded: { ...SECOND, findings: 1, note: "kept" },
      recount: { findings: 2 },
      written: { ...SECOND, findings: 2, note: "kept" },
    },
    {
      recorded: { ...SECOND, findings: 3, held: 2, note: "kept" },
      recount: { findings: 1 },
      written: { ...SECOND, findings: 1, note: "kept" },
    },
  ])(
    "writes $recount over $recorded, dropping a held key an earlier Hone wrote",
    ({ recorded, recount, written }) => {
      const documents = [{ file: DEBT_FILE, document: { version: 2, records: [recorded] } }];

      const recounted = mapRecountsToDocuments({
        documents,
        recounts: [{ place: { file: DEBT_FILE, index: 0 }, ...recount }],
      });

      expect(recounted).toEqual({
        outcome: "ok",
        value: [{ file: DEBT_FILE, document: { version: 2, records: [written] } }],
      });
    },
  );

  it("writes only the documents that hold a recounted place", () => {
    const documents = [HELD, { file: OTHER_FILE, document: { version: 2, records: [THIRD] } }];

    const recounted = mapRecountsToDocuments({
      documents,
      recounts: [{ place: { file: DEBT_FILE, index: 0 }, findings: 0 }],
    });

    expect(recounted).toEqual({
      outcome: "ok",
      value: [
        { file: DEBT_FILE, document: { version: 2, records: [{ ...FIRST, findings: 0 }, SECOND] } },
      ],
    });
  });

  it("refuses to recount an entry it cannot read as fields, naming its place, rather than leave it as it was", () => {
    const documents = [{ file: DEBT_FILE, document: { version: 2, records: [FIRST, "debt"] } }];

    const recounted = mapRecountsToDocuments({
      documents,
      recounts: [{ place: { file: DEBT_FILE, index: 1 }, findings: 1 }],
    });

    expect(recounted).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [
          {
            kind: "document-refused",
            file: DEBT_FILE,
            issues: [{ path: ["records", 1], message: expect.any(String) }],
          },
        ],
      },
    });
  });
});
