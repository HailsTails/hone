import { assert, describe, expect, it } from "vitest";

import type { RecordsDocument } from "../../../domain/records/hone-records/hone-record.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import {
  documentsWithAdded,
  documentsWithRemoved,
  mapRecountsToDocuments,
  mapRepointingsToDocuments,
  placeOfAddition,
  replaceEvidence,
} from "./records-edit.ts";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const OTHER_FILE = "hone-records/debt/date-used-directly.json";

const MOVED_FILE = "src/moved/b.ts";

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
    const held = { ...HELD, file: debtFile.value };
    const additions = [{ file: debtFile.value, entry: THIRD }];

    const added = documentsWithAdded({ documents: [held], additions });

    expect(added).toEqual({
      outcome: "ok",
      value: [{ file: debtFile.value, document: { version: 2, records: [FIRST, SECOND, THIRD] } }],
    });
  });

  it("returns only the documents it changed, in the order it first adds to them", () => {
    const files = everyOk({ entries: [DEBT_FILE, OTHER_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [debtFile, otherFile] = files.value;
    const held = { ...HELD, file: debtFile };

    const added = documentsWithAdded({
      documents: [held],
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
        refusals: [
          {
            kind: "document-refused",
            file: debtFile.value,
            fields: [{ kind: "field-refused", path: ["version"], refusal: { kind: "missing" } }],
          },
        ],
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
    const held = { ...HELD, file: debtFile.value };
    const addition = { file: debtFile.value, entry: THIRD };

    const place = placeOfAddition({ documents: [held], addition });

    expect(place).toEqual({ file: debtFile.value, index: 2 });
  });
});

describe("removing records from the documents hone-records holds", () => {
  it("writes the document back without the records at the places, keeping the others as they are", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const held = { ...HELD, file: debtFile.value };
    const places = [{ file: debtFile.value, index: 0 }];

    const removed = documentsWithRemoved({ documents: [held], places });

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
    const held = { ...HELD, file: debtFile.value };
    const places = [
      { file: debtFile.value, index: 1 },
      { file: debtFile.value, index: 0 },
    ];

    const removed = documentsWithRemoved({ documents: [held], places });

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
        refusals: [
          {
            kind: "document-refused",
            file: debtFile.value,
            fields: [
              { kind: "field-refused", path: [], refusal: { kind: "wrong-type", type: "object" } },
            ],
          },
        ],
      },
    });
  });
});

describe("replacing the evidence of a held location", () => {
  it("writes the evidence given, leaving every other text and record as the file has it", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const located = {
      owes: "hone:declared-not-asserted",
      file: "src/b.ts",
      whyChain: {
        owner: "capture 01a0b421",
        rootEvidence: "src/root.ts:9",
        whys: [
          { evidence: "src/one.ts:1", why: " Why one?", because: "Because one." },
          { why: "Why two?", because: "Because two.", evidence: "src/two.ts:2" },
        ],
        rootCause: "The root.",
      },
      answers: "claimed-type",
    };
    const givenWhys = [
      { why: "Why one?", because: "Because one.", evidence: "src/one.ts:11" },
      { why: "Why two?", because: "Because two.", evidence: "src/two.ts:22" },
    ];

    const replaced = replaceEvidence({
      documents: [
        { file: debtFile.value, document: { version: 2, records: [FIRST, located, THIRD] } },
      ],
      replacement: {
        place: { file: debtFile.value, index: 1 },
        evidence: { whys: givenWhys, rootEvidence: "src/root.ts:99" },
      },
    });

    expect(replaced).toEqual({
      outcome: "ok",
      value: [
        {
          file: DEBT_FILE,
          document: {
            version: 2,
            records: [
              FIRST,
              {
                owes: "hone:declared-not-asserted",
                file: "src/b.ts",
                whyChain: {
                  owner: "capture 01a0b421",
                  rootEvidence: "src/root.ts:99",
                  whys: [
                    { evidence: "src/one.ts:11", why: " Why one?", because: "Because one." },
                    { why: "Why two?", because: "Because two.", evidence: "src/two.ts:22" },
                  ],
                  rootCause: "The root.",
                },
                answers: "claimed-type",
              },
              THIRD,
            ],
          },
        },
      ],
    });
  });

  it("refuses the file, naming the field, when the record at the place states no why chain", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");

    const replaced = replaceEvidence({
      documents: [{ ...HELD, file: debtFile.value }],
      replacement: {
        place: { file: debtFile.value, index: 1 },
        evidence: { whys: [], rootEvidence: "src/root.ts:99" },
      },
    });

    expect(replaced).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [
          {
            kind: "document-refused",
            file: DEBT_FILE,
            fields: [
              {
                kind: "field-refused",
                path: ["records", 1, "whyChain"],
                refusal: { kind: "missing" },
              },
            ],
          },
        ],
      },
    });
  });
});

describe("repointing records at the path their file moved to", () => {
  it("changes only the file of each record repointed, keeping every other field and record as it was", () => {
    const files = everyOk({ entries: [DEBT_FILE, MOVED_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [debtFile, moved] = files.value;
    const noted = { answers: "claimed-type", file: "src/c.ts", note: "kept" };
    const documents = [{ file: debtFile, document: { version: 2, records: [FIRST, noted] } }];

    const repointed = mapRepointingsToDocuments({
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
            records: [FIRST, { answers: "claimed-type", file: moved, note: "kept" }],
          },
        },
      ],
    });
  });

  it("drops a held key an earlier Hone wrote on a record it repoints", () => {
    const files = everyOk({ entries: [DEBT_FILE, MOVED_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [debtFile, moved] = files.value;
    const counted = { answers: "claimed-type", file: "src/c.ts", findings: 2, held: 1 };
    const documents = [{ file: debtFile, document: { version: 2, records: [counted] } }];

    const repointed = mapRepointingsToDocuments({
      documents,
      repointings: [{ place: { file: debtFile, index: 0 }, file: moved }],
    });

    expect(repointed).toEqual({
      outcome: "ok",
      value: [
        {
          file: "hone-records/debt/claimed-type.json",
          document: {
            version: 2,
            records: [{ answers: "claimed-type", file: "src/moved/b.ts", findings: 2 }],
          },
        },
      ],
    });
  });

  it("returns one document for each records file it repointed in", () => {
    const files = everyOk({
      entries: [DEBT_FILE, OTHER_FILE, MOVED_FILE] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");
    const [debtFile, otherFile, moved] = files.value;
    const held = { ...HELD, file: debtFile };

    const repointed = mapRepointingsToDocuments({
      documents: [held, { file: otherFile, document: { version: 2, records: [THIRD] } }],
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
          document: { version: 2, records: [{ answers: "claimed-type", file: moved }] },
        },
        {
          file: debtFile,
          document: {
            version: 2,
            records: [{ answers: "claimed-type", file: moved }, SECOND],
          },
        },
      ],
    });
  });

  it("refuses to repoint in a document that is not a records document, so it never rewrites what it cannot read", () => {
    const files = everyOk({ entries: [DEBT_FILE, MOVED_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [debtFile, moved] = files.value;
    const documents = [{ file: debtFile, document: { records: [FIRST] } }];

    const repointed = mapRepointingsToDocuments({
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
            fields: [{ kind: "field-refused", path: ["version"], refusal: { kind: "missing" } }],
          },
        ],
      },
    });
  });

  it("refuses to repoint an entry it cannot read as fields, naming its place, rather than leave it pointing at the old path", () => {
    const files = everyOk({ entries: [DEBT_FILE, MOVED_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [debtFile, moved] = files.value;
    const documents = [{ file: debtFile, document: { version: 2, records: [FIRST, "debt"] } }];

    const repointed = mapRepointingsToDocuments({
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
            fields: [
              {
                kind: "field-refused",
                path: ["records", 1],
                refusal: { kind: "wrong-type", type: "object" },
              },
            ],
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

    const recounted = mapRecountsToDocuments({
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
      const debtFile = createRepoPath(DEBT_FILE);
      assert(debtFile.outcome === "ok");
      const documents = [{ file: debtFile.value, document: { version: 2, records: [recorded] } }];

      const recounted = mapRecountsToDocuments({
        documents,
        recounts: [{ place: { file: debtFile.value, index: 0 }, ...recount }],
      });

      expect(recounted).toEqual({
        outcome: "ok",
        value: [{ file: debtFile.value, document: { version: 2, records: [written] } }],
      });
    },
  );

  it("writes only the documents that hold a recounted place", () => {
    const files = everyOk({ entries: [DEBT_FILE, OTHER_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [debtFile, otherFile] = files.value;
    const documents = [
      { ...HELD, file: debtFile },
      { file: otherFile, document: { version: 2, records: [THIRD] } },
    ];

    const recounted = mapRecountsToDocuments({
      documents,
      recounts: [{ place: { file: debtFile, index: 0 }, findings: 0 }],
    });

    expect(recounted).toEqual({
      outcome: "ok",
      value: [
        { file: debtFile, document: { version: 2, records: [{ ...FIRST, findings: 0 }, SECOND] } },
      ],
    });
  });

  it("refuses to recount an entry it cannot read as fields, naming its place, rather than leave it as it was", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const documents = [
      { file: debtFile.value, document: { version: 2, records: [FIRST, "debt"] } },
    ];

    const recounted = mapRecountsToDocuments({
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
            fields: [
              {
                kind: "field-refused",
                path: ["records", 1],
                refusal: { kind: "wrong-type", type: "object" },
              },
            ],
          },
        ],
      },
    });
  });
});
