import { describe, expect, it } from "vitest";

import { repoPathSchema } from "../repo-path.ts";
import { createRecordsDocument, mapDocumentToText } from "./records-text.ts";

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
