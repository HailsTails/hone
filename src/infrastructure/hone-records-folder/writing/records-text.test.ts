import { describe, expect, it } from "vitest";

import { repoPathSchema } from "../repo-path.ts";
import { RECORDS_FORMAT, createRecordsDocument, mapDocumentToText } from "./records-text.ts";

describe("mapDocumentToText", () => {
  it("is the document's object at two spaces of indent, then a newline", () => {
    const document = {
      version: 2,
      records: [
        { answers: "claimed-type", file: "src/a.ts" },
        { answers: "claimed-type", file: "src/b.ts" },
      ],
    };

    const recordsText = mapDocumentToText({ document });

    expect(recordsText).toBe(
      '{\n  "version": 2,\n  "records": [\n    {\n      "answers": "claimed-type",\n      "file": "src/a.ts"\n    },\n    {\n      "answers": "claimed-type",\n      "file": "src/b.ts"\n    }\n  ]\n}\n',
    );
  });
});

describe("createRecordsDocument", () => {
  it("holds the records under the records version, at their file", () => {
    const file = repoPathSchema.parse("hone-records/debt/claimed-type.json");
    const records = [
      { answers: "claimed-type", file: "src/a.ts" },
      { answers: "claimed-type", file: "src/b.ts" },
    ];

    const document = createRecordsDocument({ file, records });

    expect(document).toEqual({
      file: "hone-records/debt/claimed-type.json",
      document: {
        version: 2,
        records: [
          { answers: "claimed-type", file: "src/a.ts" },
          { answers: "claimed-type", file: "src/b.ts" },
        ],
      },
    });
  });
});

describe("RECORDS_FORMAT writing an upgraded records document", () => {
  it("writes each record's fields in the order version 2 writes them, leaving out a field the record has none for", () => {
    const file = repoPathSchema.parse("hone-records/debt/loop-keyword.json");
    const aFile = repoPathSchema.parse("src/a.ts");
    const bFile = repoPathSchema.parse("src/b.ts");
    const carried = { kind: "file-carve-out", clause: "CD-15#loops" };
    const document = {
      file,
      version: 2,
      records: [
        { kind: "stated-debt", answers: "loop-keyword#loops", file: aFile, note: "legacy loop" },
        { kind: "stated-debt", answers: "loop-keyword#loops", file: bFile },
        {
          kind: "carried",
          answers: "loop-keyword#loops",
          file: aFile,
          outsideParty: "uuid",
          carried,
        },
        { kind: "carried", answers: "loop-keyword#loops", file: bFile, carried },
      ],
    } as const;

    const written = RECORDS_FORMAT.mapUpgradedToWritten({ document });
    const recordsText = RECORDS_FORMAT.mapDocumentToText({ document: written.document });

    expect(written.file).toBe("hone-records/debt/loop-keyword.json");
    expect(recordsText).toBe(
      '{\n  "version": 2,\n  "records": [\n    {\n      "answers": "loop-keyword#loops",\n      "file": "src/a.ts",\n      "note": "legacy loop"\n    },\n    {\n      "answers": "loop-keyword#loops",\n      "file": "src/b.ts"\n    },\n    {\n      "answers": "loop-keyword#loops",\n      "file": "src/a.ts",\n      "outsideParty": "uuid",\n      "carried": {\n        "kind": "file-carve-out",\n        "clause": "CD-15#loops"\n      }\n    },\n    {\n      "answers": "loop-keyword#loops",\n      "file": "src/b.ts",\n      "carried": {\n        "kind": "file-carve-out",\n        "clause": "CD-15#loops"\n      }\n    }\n  ]\n}\n',
    );
  });
});
