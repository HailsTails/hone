import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { readEntries } from "./records-entries.ts";

const FILE = "hone-records/debt/claimed-type.json";

describe("readEntries", () => {
  it("gives the records a document holds", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const document = {
      file: file.value,
      document: {
        version: 2,
        records: [
          { answers: "claimed-type", file: "src/a.ts" },
          { answers: "claimed-type#cast-expressions", file: "src/b.ts" },
        ],
      },
    };

    const entries = readEntries({ document });

    expect(entries).toEqual({
      outcome: "ok",
      value: [
        { answers: "claimed-type", file: "src/a.ts" },
        { answers: "claimed-type#cast-expressions", file: "src/b.ts" },
      ],
    });
  });

  it("refuses a document that is not a version 2 records document, naming its file", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const document = {
      file: file.value,
      document: { records: [{ answers: "claimed-type", file: "src/a.ts" }] },
    };

    const entries = readEntries({ document });

    expect(entries).toEqual({
      outcome: "failed",
      error: {
        kind: "document-refused",
        file: file.value,
        fields: [{ kind: "field-refused", path: ["version"], refusal: { kind: "missing" } }],
      },
    });
  });
});
