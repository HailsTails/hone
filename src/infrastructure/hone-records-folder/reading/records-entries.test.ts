import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { readEntries } from "./records-entries.ts";

describe("readEntries", () => {
  it("gives the records a document holds", () => {
    const claimedTypeJson = createRepoPath("hone-records/debt/claimed-type.json");
    assert(claimedTypeJson.outcome === "ok");

    const document = {
      file: claimedTypeJson.value,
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
    const claimedTypeJson = createRepoPath("hone-records/debt/claimed-type.json");
    assert(claimedTypeJson.outcome === "ok");

    const document = {
      file: claimedTypeJson.value,
      document: { records: [{ answers: "claimed-type", file: "src/a.ts" }] },
    };

    const entries = readEntries({ document });

    expect(entries).toEqual({
      outcome: "failed",
      error: {
        kind: "document-refused",
        file: claimedTypeJson.value,
        issues: [{ path: ["version"], message: expect.any(String) }],
      },
    });
  });
});
