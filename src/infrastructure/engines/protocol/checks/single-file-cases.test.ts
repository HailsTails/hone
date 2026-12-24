import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import type { SourceCase } from "../../../../domain/rule-set/rule-set-types.ts";
import { refuseAlongsideCases } from "./single-file-cases.ts";

describe("cases an engine runs one file at a time", () => {
  it("hands back cases written in one file", () => {
    const file = createRepoPath("src/rows.ts");
    assert(file.outcome === "ok");
    const cases: readonly SourceCase[] = [
      { name: "a literal", fileName: file.value, source: "const a = 1;\n", expectedLines: [] },
    ];

    const refused = refuseAlongsideCases({ cases });

    expect(refused).toEqual({ outcome: "ok", value: cases });
  });

  it("refuses the first case that brings files alongside, by name", () => {
    const file = createRepoPath("src/rows.ts");
    const other = createRepoPath("src/other.ts");
    assert(file.outcome === "ok");
    assert(other.outcome === "ok");
    const cases: readonly SourceCase[] = [
      { name: "a literal", fileName: file.value, source: "const a = 1;\n", expectedLines: [] },
      {
        name: "a copy in another file",
        fileName: file.value,
        source: "const a = /x/;\n",
        expectedLines: [1],
        alongside: [{ fileName: other.value, source: "const b = /x/;\n" }],
      },
      {
        name: "a later copy",
        fileName: file.value,
        source: "const a = /y/;\n",
        expectedLines: [1],
        alongside: [{ fileName: other.value, source: "const b = /y/;\n" }],
      },
    ];

    const refused = refuseAlongsideCases({ cases });

    expect(refused).toEqual({
      outcome: "failed",
      error: { kind: "case-alongside-unsupported", caseName: "a copy in another file" },
    });
  });
});
