import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { mapFoundTreeFailureToText } from "./found-tree-failure-text.ts";

describe("mapFoundTreeFailureToText", () => {
  it("names the file that could not be read, and why", () => {
    const file = createRepoPath("rules/acme/old.json");
    assert(file.outcome === "ok");

    const text = mapFoundTreeFailureToText({
      failure: {
        kind: "found-tree-file-unreadable",
        file: file.value,
        detail: { kind: "parser-text", parser: "node", text: "EISDIR" },
      },
    });

    expect(text).toMatch(/^rules\/acme\/old\.json .*"EISDIR"$/u);
  });

  it("carries every field of the failure to read the records", () => {
    const text = mapFoundTreeFailureToText({
      failure: {
        kind: "found-tree-records-unreadable",
        failure: {
          kind: "file-unreadable",
          path: "discipline-exceptions.json",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      },
    });

    expect(text).toMatch(/"file-unreadable discipline-exceptions\.json EACCES"$/u);
  });
});
