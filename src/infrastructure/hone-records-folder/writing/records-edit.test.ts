import { assert, describe, expect, it } from "vitest";

import type { RecordsDocument } from "../../../domain/records/hone-records/hone-record.ts";
import { recordsTextOf } from "../../../domain/records/hone-records/records-edit.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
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
    const paths = { debtFile: DEBT_FILE, aFile: "src/a.ts" };
    assert(areRepoPaths(paths));
    const additions = [
      {
        file: paths.debtFile,
        record: { kind: "debt", answers: "claimed-type", file: paths.aFile, findings: 1 },
      },
    ] as const;

    const added = documentsWithAdded({ documents: [], additions });

    expect(added).toEqual({
      outcome: "ok",
      value: [
        {
          file: paths.debtFile,
          document: {
            version: 2,
            records: [{ answers: "claimed-type", file: "src/a.ts", findings: 1 }],
          },
        },
      ],
    });
  });

  it("appends to a document, keeping the records it holds as they are", () => {
    const paths = { debtFile: DEBT_FILE, cFile: "src/c.ts" };
    assert(areRepoPaths(paths));
    const held = { ...HELD, file: paths.debtFile };
    const additions = [
      {
        file: paths.debtFile,
        record: { kind: "debt", answers: "claimed-type", file: paths.cFile, findings: 2 },
      },
    ] as const;

    const added = documentsWithAdded({ documents: [held], additions });

    expect(added).toEqual({
      outcome: "ok",
      value: [
        {
          file: paths.debtFile,
          document: {
            version: 2,
            records: [FIRST, SECOND, { answers: "claimed-type", file: "src/c.ts", findings: 2 }],
          },
        },
      ],
    });
  });

  it("returns only the documents it changed, in the order it first adds to them", () => {
    const files = {
      debtFile: DEBT_FILE,
      otherFile: OTHER_FILE,
      aFile: "src/a.ts",
      cFile: "src/c.ts",
    };
    assert(areRepoPaths(files));
    const { debtFile, otherFile, aFile, cFile } = files;
    const held = { ...HELD, file: debtFile };

    const added = documentsWithAdded({
      documents: [held],
      additions: [
        {
          file: otherFile,
          record: { kind: "debt", answers: "date-used-directly", file: aFile, findings: 1 },
        },
        {
          file: debtFile,
          record: { kind: "debt", answers: "claimed-type", file: cFile, findings: 1 },
        },
        {
          file: otherFile,
          record: { kind: "debt", answers: "date-used-directly", file: cFile, findings: 3 },
        },
      ],
    });

    expect(added).toEqual({
      outcome: "ok",
      value: [
        {
          file: otherFile,
          document: {
            version: 2,
            records: [
              { answers: "date-used-directly", file: "src/a.ts", findings: 1 },
              { answers: "date-used-directly", file: "src/c.ts", findings: 3 },
            ],
          },
        },
        {
          file: debtFile,
          document: {
            version: 2,
            records: [FIRST, SECOND, { answers: "claimed-type", file: "src/c.ts", findings: 1 }],
          },
        },
      ],
    });
  });

  it("writes a new debt and a new authorised location as the records files have always held them", () => {
    const paths = {
      debtFile: DEBT_FILE,
      locationFile: "hone-records/authorised-locations/claimed-type.json",
      aFile: "src/a.ts",
    };
    assert(areRepoPaths(paths));
    const whys = [
      { why: "Why one?", because: "Because one.", evidence: "src/a.ts:3" },
      { why: "Why two?", because: "Because two.", evidence: "src/a.ts:3" },
      { why: "Why three?", because: "Because three.", evidence: "src/a.ts:5" },
      { why: "Why four?", because: "Because four.", evidence: "src/a.ts:4" },
      { why: "Why five?", because: "Because five.", evidence: "src/a.ts:4" },
    ];

    const added = documentsWithAdded({
      documents: [],
      additions: [
        {
          file: paths.debtFile,
          record: {
            kind: "debt",
            answers: "claimed-type#cast-expressions",
            file: paths.aFile,
            findings: 2,
            note: "held while the client is generated",
          },
        },
        {
          file: paths.locationFile,
          record: {
            kind: "authorised-location",
            answers: "claimed-type",
            file: paths.aFile,
            outsideParty: "zod",
            targetType: "Order",
            flaggedNames: ["order"],
            pattern: "as Order",
            case: "parsed-at-a-boundary",
            owes: "the schema owns the type",
            whyChain: {
              whys,
              rootCause: "The client is generated.",
              rootEvidence: "openapi.yaml:1",
              readback: "The client is generated, therefore the cast.",
              owner: "capture 01a0b421",
            },
          },
        },
      ],
    });
    assert(added.outcome === "ok");
    const [debt, location] = added.value;
    assert(debt !== undefined);
    assert(location !== undefined);
    const texts = [
      recordsTextOf({ document: debt.document }),
      recordsTextOf({ document: location.document }),
    ];

    expect(texts).toEqual([
      `{
  "version": 2,
  "records": [
    {
      "answers": "claimed-type#cast-expressions",
      "file": "src/a.ts",
      "findings": 2,
      "note": "held while the client is generated"
    }
  ]
}
`,
      `{
  "version": 2,
  "records": [
    {
      "answers": "claimed-type",
      "file": "src/a.ts",
      "outsideParty": "zod",
      "targetType": "Order",
      "flaggedNames": [
        "order"
      ],
      "pattern": "as Order",
      "case": "parsed-at-a-boundary",
      "owes": "the schema owns the type",
      "whyChain": {
        "whys": [
          {
            "why": "Why one?",
            "because": "Because one.",
            "evidence": "src/a.ts:3"
          },
          {
            "why": "Why two?",
            "because": "Because two.",
            "evidence": "src/a.ts:3"
          },
          {
            "why": "Why three?",
            "because": "Because three.",
            "evidence": "src/a.ts:5"
          },
          {
            "why": "Why four?",
            "because": "Because four.",
            "evidence": "src/a.ts:4"
          },
          {
            "why": "Why five?",
            "because": "Because five.",
            "evidence": "src/a.ts:4"
          }
        ],
        "rootCause": "The client is generated.",
        "rootEvidence": "openapi.yaml:1",
        "readback": "The client is generated, therefore the cast.",
        "owner": "capture 01a0b421"
      }
    }
  ]
}
`,
    ]);
  });

  it("refuses to add to a document that is not a records document, so it never rewrites what it cannot read", () => {
    const paths = { debtFile: DEBT_FILE, cFile: "src/c.ts" };
    assert(areRepoPaths(paths));
    const documents = [{ file: paths.debtFile, document: { records: [] } }];

    const added = documentsWithAdded({
      documents,
      additions: [
        {
          file: paths.debtFile,
          record: { kind: "debt", answers: "claimed-type", file: paths.cFile, findings: 1 },
        },
      ],
    });

    expect(added).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [
          {
            kind: "document-refused",
            file: paths.debtFile,
            fields: [{ kind: "field-refused", path: ["version"], refusal: { kind: "missing" } }],
          },
        ],
      },
    });
  });
});

describe("where an added record would sit", () => {
  it("is the first place of a file no document holds", () => {
    const paths = { debtFile: DEBT_FILE, aFile: "src/a.ts" };
    assert(areRepoPaths(paths));
    const addition = {
      file: paths.debtFile,
      record: { kind: "debt", answers: "claimed-type", file: paths.aFile, findings: 1 },
    } as const;

    const place = placeOfAddition({ documents: [], addition });

    expect(place).toEqual({ file: paths.debtFile, index: 0 });
  });

  it("is the place after the records a document holds", () => {
    const paths = { debtFile: DEBT_FILE, cFile: "src/c.ts" };
    assert(areRepoPaths(paths));
    const held = { ...HELD, file: paths.debtFile };
    const addition = {
      file: paths.debtFile,
      record: { kind: "debt", answers: "claimed-type", file: paths.cFile, findings: 1 },
    } as const;

    const place = placeOfAddition({ documents: [held], addition });

    expect(place).toEqual({ file: paths.debtFile, index: 2 });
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
    const files = { debtFile: DEBT_FILE, moved: MOVED_FILE };
    assert(areRepoPaths(files));
    const { debtFile, moved } = files;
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
    const files = { debtFile: DEBT_FILE, moved: MOVED_FILE };
    assert(areRepoPaths(files));
    const { debtFile, moved } = files;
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
    const files = { debtFile: DEBT_FILE, otherFile: OTHER_FILE, moved: MOVED_FILE };
    assert(areRepoPaths(files));
    const { debtFile, otherFile, moved } = files;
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
    const files = { debtFile: DEBT_FILE, moved: MOVED_FILE };
    assert(areRepoPaths(files));
    const { debtFile, moved } = files;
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
    const files = { debtFile: DEBT_FILE, moved: MOVED_FILE };
    assert(areRepoPaths(files));
    const { debtFile, moved } = files;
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
    const files = { debtFile: DEBT_FILE, otherFile: OTHER_FILE };
    assert(areRepoPaths(files));
    const { debtFile, otherFile } = files;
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
