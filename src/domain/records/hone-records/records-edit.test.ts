import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import { createRecordsDocument, recordsTextOf } from "./records-edit.ts";

const FIRST = { answers: "claimed-type", file: "src/a.ts" };

describe("the text a records document is written as", () => {
  it("is the document's object at two spaces of indent, then a newline", () => {
    const recordsText = recordsTextOf({ document: { version: 2, records: [FIRST] } });

    expect(recordsText).toBe(
      '{\n  "version": 2,\n  "records": [\n    {\n      "answers": "claimed-type",\n      "file": "src/a.ts"\n    }\n  ]\n}\n',
    );
  });
});

describe("createRecordsDocument", () => {
  it("holds the records under the records version, at their file", () => {
    const file = createRepoPath("hone-records/debt/claimed-type.json");
    assert(file.outcome === "ok");

    const document = createRecordsDocument({ file: file.value, records: [FIRST] });

    expect(document).toEqual({ file: file.value, document: { version: 2, records: [FIRST] } });
  });
});
