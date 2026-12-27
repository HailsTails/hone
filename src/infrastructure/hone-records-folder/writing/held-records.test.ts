import { assert, describe, expect, it, vi } from "vitest";

import type { RecordsReader } from "../../../application/ports/records/records-reader.ts";
import { createRuleContent } from "../../../domain/language-layer/rule-content.ts";
import { mapRemovalsToEdit } from "../../../domain/records/hone-records/records-edit.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { createHeldRecords } from "./held-records.ts";
import { mapDocumentToText } from "./records-text.ts";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const OTHER_FILE = "hone-records/debt/date-used-directly.json";

const FIRST = { answers: "claimed-type", file: "src/a.ts" };

const SECOND = { answers: "claimed-type#cast-expressions", file: "src/b.ts" };

const THIRD = { answers: "claimed-type", file: "src/c.ts" };

const READER_UNASKED: RecordsReader = { recordsReadingOf: vi.fn() };

describe("the documents a read of hone-records holds", () => {
  it("are one read entry for each record of each document, at its place", () => {
    const paths = { debtFile: DEBT_FILE, otherFile: OTHER_FILE };
    assert(areRepoPaths(paths));
    const { debtFile, otherFile } = paths;
    const held = [
      { file: debtFile, document: { version: 2, records: [FIRST, SECOND] } },
      { file: otherFile, document: { version: 2, records: [THIRD] } },
    ];

    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });

    expect(records.documents).toEqual([
      {
        file: debtFile,
        entries: [
          { kind: "read", place: { file: debtFile, index: 0 } },
          { kind: "read", place: { file: debtFile, index: 1 } },
        ],
      },
      { file: otherFile, entries: [{ kind: "read", place: { file: otherFile, index: 0 } }] },
    ]);
  });

  it("hold no entry of a document that is not a records document", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const held = [{ file: debtFile.value, document: { records: [FIRST] } }];

    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });

    expect(records.documents).toEqual([{ file: debtFile.value, entries: [] }]);
  });
});

describe("reading documents through the records a read holds", () => {
  it("hands the reader each document as read, and an added record as the records files hold it", () => {
    const paths = { debtFile: DEBT_FILE, otherFile: OTHER_FILE, cFile: "src/c.ts" };
    assert(areRepoPaths(paths));
    const { debtFile, otherFile, cFile } = paths;
    const heldDebt = { file: debtFile, document: { version: 2, records: [FIRST, SECOND] } };
    const heldOther = { file: otherFile, document: { records: [THIRD] } };
    const recordsReader = { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() };
    const records = createHeldRecords({ held: [heldDebt, heldOther], recordsReader });
    const base = { measured: "yes", documents: [heldOther], unmapped: [] } as const;
    const content = createRuleContent({ catalogues: [] });

    records.mapDocumentsToReading({
      documents: [
        {
          file: debtFile,
          entries: [
            { kind: "read", place: { file: debtFile, index: 0 } },
            { kind: "read", place: { file: debtFile, index: 1 } },
            {
              kind: "added",
              record: { kind: "debt", answers: "claimed-type", file: cFile, findings: 2 },
            },
          ],
        },
        { file: otherFile, entries: [] },
      ],
      content,
      base,
    });

    expect(recordsReader.recordsReadingOf).toHaveBeenCalledWith({
      documents: [
        {
          file: debtFile,
          document: {
            version: 2,
            records: [FIRST, SECOND, { answers: "claimed-type", file: "src/c.ts", findings: 2 }],
          },
        },
        heldOther,
      ],
      content,
      base,
    });
  });
});

describe("writing an edit of the records a read holds", () => {
  it("writes a document whose entries are as read as the very document read, its key order kept", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const heldDebt = { file: debtFile.value, document: { records: [FIRST], version: 2 } };
    const records = createHeldRecords({ held: [heldDebt], recordsReader: READER_UNASKED });

    const written = records.mapEditToWritten({
      edit: {
        write: [
          {
            file: debtFile.value,
            entries: [{ kind: "read", place: { file: debtFile.value, index: 0 } }],
          },
        ],
        remove: [],
        removed: [],
      },
    });
    assert(written.outcome === "ok");
    const [document] = written.value.write;
    assert(document !== undefined);

    const text = mapDocumentToText({ document: document.document });

    expect(text).toBe(
      '{\n  "records": [\n    {\n      "answers": "claimed-type",\n      "file": "src/a.ts"\n    }\n  ],\n  "version": 2\n}\n',
    );
  });

  it("writes the records read at the entries kept, in the entries' order, and names the files removed", () => {
    const paths = { debtFile: DEBT_FILE, otherFile: OTHER_FILE };
    assert(areRepoPaths(paths));
    const { debtFile, otherFile } = paths;
    const held = [{ file: debtFile, document: { version: 2, records: [FIRST, SECOND, THIRD] } }];
    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });

    const written = records.mapEditToWritten({
      edit: {
        write: [
          {
            file: debtFile,
            entries: [
              { kind: "read", place: { file: debtFile, index: 2 } },
              { kind: "read", place: { file: debtFile, index: 0 } },
            ],
          },
        ],
        remove: [otherFile],
        removed: [],
      },
    });

    expect(written).toEqual({
      outcome: "ok",
      value: {
        write: [{ file: debtFile, document: { version: 2, records: [THIRD, FIRST] } }],
        remove: [otherFile],
      },
    });
  });

  it("removes every file the edit empties, and writes no file it empties", () => {
    const paths = { debtFile: DEBT_FILE, otherFile: OTHER_FILE };
    assert(areRepoPaths(paths));
    const { debtFile, otherFile } = paths;
    const held = [
      { file: debtFile, document: { version: 2, records: [FIRST] } },
      { file: otherFile, document: { version: 2, records: [THIRD] } },
    ];
    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });

    const written = records.mapEditToWritten({
      edit: {
        write: [],
        remove: [debtFile, otherFile],
        removed: [
          { file: debtFile, index: 0 },
          { file: otherFile, index: 0 },
        ],
      },
    });

    expect(written).toEqual({ outcome: "ok", value: { write: [], remove: [debtFile, otherFile] } });
  });

  it("writes a new debt as the records files have always held it", () => {
    const paths = { debtFile: DEBT_FILE, aFile: "src/a.ts" };
    assert(areRepoPaths(paths));
    const records = createHeldRecords({ held: [], recordsReader: READER_UNASKED });
    const debt = {
      kind: "debt",
      answers: "claimed-type#cast-expressions",
      file: paths.aFile,
      findings: 2,
      note: "held while the client is generated",
    } as const;

    const written = records.mapEditToWritten({
      edit: {
        write: [{ file: paths.debtFile, entries: [{ kind: "added", record: debt }] }],
        remove: [],
        removed: [],
      },
    });
    assert(written.outcome === "ok");
    const [document] = written.value.write;
    assert(document !== undefined);
    const text = mapDocumentToText({ document: document.document });

    expect(text).toBe(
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
    );
  });

  it("writes a new authorised location as the records files have always held it", () => {
    const paths = {
      locationFile: "hone-records/authorised-locations/claimed-type.json",
      aFile: "src/a.ts",
    };
    assert(areRepoPaths(paths));
    const { locationFile, aFile } = paths;
    const records = createHeldRecords({ held: [], recordsReader: READER_UNASKED });
    const location = {
      kind: "authorised-location",
      answers: "claimed-type",
      file: aFile,
      outsideParty: "zod",
      targetType: "Order",
      flaggedNames: ["order"],
      pattern: "as Order",
      case: "parsed-at-a-boundary",
      owes: "the schema owns the type",
      whyChain: {
        whys: [
          { why: "Why one?", because: "Because one.", evidence: "src/a.ts:3" },
          { why: "Why two?", because: "Because two.", evidence: "src/a.ts:3" },
          { why: "Why three?", because: "Because three.", evidence: "src/a.ts:5" },
          { why: "Why four?", because: "Because four.", evidence: "src/a.ts:4" },
          { why: "Why five?", because: "Because five.", evidence: "src/a.ts:4" },
        ],
        rootCause: "The client is generated.",
        rootEvidence: "openapi.yaml:1",
        readback: "The client is generated, therefore the cast.",
        owner: "capture 01a0b421",
      },
    } as const;

    const written = records.mapEditToWritten({
      edit: {
        write: [{ file: locationFile, entries: [{ kind: "added", record: location }] }],
        remove: [],
        removed: [],
      },
    });
    assert(written.outcome === "ok");
    const [document] = written.value.write;
    assert(document !== undefined);
    const text = mapDocumentToText({ document: document.document });

    expect(text).toBe(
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
    );
  });

  it("refuses to add to a document that is not a records document, so it never rewrites what it cannot read", () => {
    const paths = { debtFile: DEBT_FILE, cFile: "src/c.ts" };
    assert(areRepoPaths(paths));
    const held = [{ file: paths.debtFile, document: { records: [] } }];
    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });

    const written = records.mapEditToWritten({
      edit: {
        write: [
          {
            file: paths.debtFile,
            entries: [
              {
                kind: "added",
                record: { kind: "debt", answers: "claimed-type", file: paths.cFile, findings: 1 },
              },
            ],
          },
        ],
        remove: [],
        removed: [],
      },
    });

    expect(written).toEqual({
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

  it.each([
    { index: 2, file: DEBT_FILE },
    { index: 0, file: OTHER_FILE },
  ])("refuses a place it never read, $file at $index, writing nothing", ({ index, file }) => {
    const paths = { debtFile: DEBT_FILE, place: file };
    assert(areRepoPaths(paths));
    const held = [{ file: paths.debtFile, document: { version: 2, records: [FIRST, SECOND] } }];
    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });

    const written = records.mapEditToWritten({
      edit: {
        write: [
          {
            file: paths.debtFile,
            entries: [{ kind: "read", place: { file: paths.place, index } }],
          },
        ],
        remove: [],
        removed: [],
      },
    });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [{ kind: "place-unread", file: paths.place, index }],
      },
    });
  });
});

describe("writing a repointed or recounted entry", () => {
  it("changes only the file of a repointed record, keeping every other field and record as it was", () => {
    const paths = { debtFile: DEBT_FILE, moved: "src/moved/b.ts" };
    assert(areRepoPaths(paths));
    const { debtFile, moved } = paths;
    const noted = { answers: "claimed-type", file: "src/c.ts", note: "kept" };
    const held = [{ file: debtFile, document: { version: 2, records: [FIRST, noted] } }];
    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });

    const written = records.mapEditToWritten({
      edit: {
        write: [
          {
            file: debtFile,
            entries: [
              { kind: "read", place: { file: debtFile, index: 0 } },
              { kind: "read", place: { file: debtFile, index: 1 }, file: moved },
            ],
          },
        ],
        remove: [],
        removed: [],
      },
    });

    expect(written).toEqual({
      outcome: "ok",
      value: {
        write: [
          {
            file: debtFile,
            document: {
              version: 2,
              records: [FIRST, { answers: "claimed-type", file: "src/moved/b.ts", note: "kept" }],
            },
          },
        ],
        remove: [],
      },
    });
  });

  it.each([
    {
      recorded: { ...SECOND, findings: 1, note: "kept" },
      written: { ...SECOND, findings: 2, note: "kept" },
    },
    {
      recorded: { ...SECOND, findings: 3, held: 2, note: "kept" },
      written: { ...SECOND, findings: 2, note: "kept" },
    },
  ])(
    "writes a count of 2 over $recorded, dropping a held key an earlier Hone wrote",
    ({ recorded, written }) => {
      const debtFile = createRepoPath(DEBT_FILE);
      assert(debtFile.outcome === "ok");
      const held = [{ file: debtFile.value, document: { version: 2, records: [FIRST, recorded] } }];
      const records = createHeldRecords({ held, recordsReader: READER_UNASKED });

      const edited = records.mapEditToWritten({
        edit: {
          write: [
            {
              file: debtFile.value,
              entries: [
                { kind: "read", place: { file: debtFile.value, index: 0 } },
                { kind: "read", place: { file: debtFile.value, index: 1 }, findings: 2 },
              ],
            },
          ],
          remove: [],
          removed: [],
        },
      });

      expect(edited).toEqual({
        outcome: "ok",
        value: {
          write: [{ file: debtFile.value, document: { version: 2, records: [FIRST, written] } }],
          remove: [],
        },
      });
    },
  );

  it("drops a held key an earlier Hone wrote on a record it repoints", () => {
    const paths = { debtFile: DEBT_FILE, moved: "src/moved/b.ts" };
    assert(areRepoPaths(paths));
    const { debtFile, moved } = paths;
    const counted = { answers: "claimed-type", file: "src/c.ts", findings: 2, held: 1 };
    const held = [{ file: debtFile, document: { version: 2, records: [counted] } }];
    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });

    const written = records.mapEditToWritten({
      edit: {
        write: [
          {
            file: debtFile,
            entries: [{ kind: "read", place: { file: debtFile, index: 0 }, file: moved }],
          },
        ],
        remove: [],
        removed: [],
      },
    });

    expect(written).toEqual({
      outcome: "ok",
      value: {
        write: [
          {
            file: debtFile,
            document: {
              version: 2,
              records: [{ answers: "claimed-type", file: "src/moved/b.ts", findings: 2 }],
            },
          },
        ],
        remove: [],
      },
    });
  });

  it("refuses to recount an entry it cannot read as fields, naming its place, rather than leave it as it was", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const held = [{ file: debtFile.value, document: { version: 2, records: [FIRST, "debt"] } }];
    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });

    const written = records.mapEditToWritten({
      edit: {
        write: [
          {
            file: debtFile.value,
            entries: [
              { kind: "read", place: { file: debtFile.value, index: 0 } },
              { kind: "read", place: { file: debtFile.value, index: 1 }, findings: 1 },
            ],
          },
        ],
        remove: [],
        removed: [],
      },
    });

    expect(written).toEqual({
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

describe("writing an entry with new evidence", () => {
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
    const held = [
      { file: debtFile.value, document: { version: 2, records: [FIRST, located, THIRD] } },
    ];
    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });
    const evidence = {
      whys: [{ evidence: "src/one.ts:11" }, { evidence: "src/two.ts:22" }],
      rootEvidence: "src/root.ts:99",
    };

    const written = records.mapEditToWritten({
      edit: {
        write: [
          {
            file: debtFile.value,
            entries: [
              { kind: "read", place: { file: debtFile.value, index: 0 } },
              { kind: "read", place: { file: debtFile.value, index: 1 }, evidence },
              { kind: "read", place: { file: debtFile.value, index: 2 } },
            ],
          },
        ],
        remove: [],
        removed: [],
      },
    });
    assert(written.outcome === "ok");
    const [document] = written.value.write;
    assert(document !== undefined);

    const text = mapDocumentToText({ document: document.document });

    expect(text).toBe(
      `{
  "version": 2,
  "records": [
    {
      "answers": "claimed-type",
      "file": "src/a.ts"
    },
    {
      "owes": "hone:declared-not-asserted",
      "file": "src/b.ts",
      "whyChain": {
        "owner": "capture 01a0b421",
        "rootEvidence": "src/root.ts:99",
        "whys": [
          {
            "evidence": "src/one.ts:11",
            "why": " Why one?",
            "because": "Because one."
          },
          {
            "why": "Why two?",
            "because": "Because two.",
            "evidence": "src/two.ts:22"
          }
        ],
        "rootCause": "The root."
      },
      "answers": "claimed-type"
    },
    {
      "answers": "claimed-type",
      "file": "src/c.ts"
    }
  ]
}
`,
    );
  });

  it("refuses the file, naming the field, when the record at the place states no why chain", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const held = [{ file: debtFile.value, document: { version: 2, records: [FIRST, SECOND] } }];
    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });
    const evidence = { whys: [], rootEvidence: "src/root.ts:99" };

    const written = records.mapEditToWritten({
      edit: {
        write: [
          {
            file: debtFile.value,
            entries: [
              { kind: "read", place: { file: debtFile.value, index: 0 } },
              { kind: "read", place: { file: debtFile.value, index: 1 }, evidence },
            ],
          },
        ],
        remove: [],
        removed: [],
      },
    });

    expect(written).toEqual({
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

describe("writing an edit to a file that is not a records document", () => {
  it("refuses a removal from it, naming the file, and writes nothing", () => {
    const paths = { debtFile: DEBT_FILE, otherFile: OTHER_FILE };
    assert(areRepoPaths(paths));
    const held = [
      { file: paths.debtFile, document: { records: [FIRST] } },
      { file: paths.otherFile, document: { version: 2, records: [THIRD] } },
    ];
    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });

    const written = records.mapEditToWritten({
      edit: {
        write: [
          { file: paths.otherFile, entries: [] },
          { file: paths.debtFile, entries: [] },
        ],
        remove: [],
        removed: [],
      },
    });

    expect(written).toEqual({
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

  it("refuses removals of records from it that the edit leaves out of its writes, naming the file once", () => {
    const paths = { debtFile: DEBT_FILE, otherFile: OTHER_FILE };
    assert(areRepoPaths(paths));
    const { debtFile, otherFile } = paths;
    const held = [
      { file: debtFile, document: { records: [FIRST, SECOND] } },
      { file: otherFile, document: { version: 2, records: [THIRD] } },
    ];
    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });
    const edit = mapRemovalsToEdit({
      documents: records.documents,
      places: [
        { file: debtFile, index: 0 },
        { file: debtFile, index: 1 },
      ],
    });

    const written = records.mapEditToWritten({ edit });

    expect(written).toEqual({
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

  it("refuses a removal at a place the records files do not hold, naming the place", () => {
    const paths = { debtFile: DEBT_FILE, otherFile: OTHER_FILE };
    assert(areRepoPaths(paths));
    const { debtFile, otherFile } = paths;
    const held = [{ file: debtFile, document: { version: 2, records: [FIRST] } }];
    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });

    const written = records.mapEditToWritten({
      edit: {
        write: [],
        remove: [debtFile],
        removed: [
          { file: debtFile, index: 1 },
          { file: otherFile, index: 0 },
        ],
      },
    });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [
          { kind: "place-unread", file: debtFile, index: 1 },
          { kind: "place-unread", file: otherFile, index: 0 },
        ],
      },
    });
  });

  it("refuses a repointing in it, naming the file, and writes nothing", () => {
    const paths = { debtFile: DEBT_FILE, movedFile: "src/moved.ts" };
    assert(areRepoPaths(paths));
    const held = [{ file: paths.debtFile, document: { records: [FIRST] } }];
    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });

    const written = records.mapEditToWritten({
      edit: {
        write: [
          {
            file: paths.debtFile,
            entries: [
              { kind: "read", place: { file: paths.debtFile, index: 0 }, file: paths.movedFile },
            ],
          },
        ],
        remove: [],
        removed: [],
      },
    });

    expect(written).toEqual({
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

  it("refuses a reading that adds to it, naming the file, and asks the reader nothing", () => {
    const paths = { debtFile: DEBT_FILE, cFile: "src/c.ts" };
    assert(areRepoPaths(paths));
    const held = [{ file: paths.debtFile, document: { records: [FIRST] } }];
    const recordsReader = { recordsReadingOf: vi.fn<RecordsReader["recordsReadingOf"]>() };
    const records = createHeldRecords({ held, recordsReader });

    const read = records.mapDocumentsToReading({
      documents: [
        {
          file: paths.debtFile,
          entries: [
            {
              kind: "added",
              record: { kind: "debt", answers: "claimed-type", file: paths.cFile, findings: 1 },
            },
          ],
        },
      ],
      content: createRuleContent({ catalogues: [] }),
      base: { measured: "yes", documents: [], unmapped: [] },
    });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "document-refused",
          file: paths.debtFile,
          fields: [{ kind: "field-refused", path: ["version"], refusal: { kind: "missing" } }],
        },
      ],
    });
    expect(recordsReader.recordsReadingOf).not.toHaveBeenCalled();
  });
});

describe("writing a document whose entries differ from the file only in places", () => {
  it("writes only the record kept when a file's later record is removed", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const held = [{ file: debtFile.value, document: { version: 2, records: [FIRST, SECOND] } }];
    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });

    const written = records.mapEditToWritten({
      edit: {
        write: [
          {
            file: debtFile.value,
            entries: [{ kind: "read", place: { file: debtFile.value, index: 0 } }],
          },
        ],
        remove: [],
        removed: [],
      },
    });

    expect(written).toEqual({
      outcome: "ok",
      value: {
        write: [{ file: debtFile.value, document: { version: 2, records: [FIRST] } }],
        remove: [],
      },
    });
  });

  it("writes a file's records in the entries' new order when as many entries swap places", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const held = [{ file: debtFile.value, document: { version: 2, records: [FIRST, SECOND] } }];
    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });

    const written = records.mapEditToWritten({
      edit: {
        write: [
          {
            file: debtFile.value,
            entries: [
              { kind: "read", place: { file: debtFile.value, index: 1 } },
              { kind: "read", place: { file: debtFile.value, index: 0 } },
            ],
          },
        ],
        remove: [],
        removed: [],
      },
    });

    expect(written).toEqual({
      outcome: "ok",
      value: {
        write: [{ file: debtFile.value, document: { version: 2, records: [SECOND, FIRST] } }],
        remove: [],
      },
    });
  });

  it("refuses an entry read from another file at the same index, rather than write the file as it was", () => {
    const paths = { debtFile: DEBT_FILE, otherFile: OTHER_FILE };
    assert(areRepoPaths(paths));
    const held = [
      { file: paths.debtFile, document: { version: 2, records: [FIRST] } },
      { file: paths.otherFile, document: { version: 2, records: [THIRD] } },
    ];
    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });

    const written = records.mapEditToWritten({
      edit: {
        write: [
          {
            file: paths.debtFile,
            entries: [{ kind: "read", place: { file: paths.otherFile, index: 0 } }],
          },
        ],
        remove: [],
        removed: [],
      },
    });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        kind: "records-documents",
        refusals: [{ kind: "place-unread", file: paths.otherFile, index: 0 }],
      },
    });
  });

  it("writes both a new file and a new count on one entry", () => {
    const paths = { debtFile: DEBT_FILE, movedFile: "src/moved.ts" };
    assert(areRepoPaths(paths));
    const held = [
      {
        file: paths.debtFile,
        document: { version: 2, records: [FIRST, { ...SECOND, findings: 1 }] },
      },
    ];
    const records = createHeldRecords({ held, recordsReader: READER_UNASKED });

    const written = records.mapEditToWritten({
      edit: {
        write: [
          {
            file: paths.debtFile,
            entries: [
              { kind: "read", place: { file: paths.debtFile, index: 0 } },
              {
                kind: "read",
                place: { file: paths.debtFile, index: 1 },
                file: paths.movedFile,
                findings: 3,
              },
            ],
          },
        ],
        remove: [],
        removed: [],
      },
    });

    expect(written).toEqual({
      outcome: "ok",
      value: {
        write: [
          {
            file: paths.debtFile,
            document: {
              version: 2,
              records: [
                FIRST,
                { answers: "claimed-type#cast-expressions", file: "src/moved.ts", findings: 3 },
              ],
            },
          },
        ],
        remove: [],
      },
    });
  });
});
