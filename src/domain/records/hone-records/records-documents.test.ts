import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import { createRecordsDocuments } from "./records-documents.ts";

describe("createRecordsDocuments", () => {
  it("files each record under its file, keeping the records of one file in the order filed", () => {
    const loopsFile = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(loopsFile.outcome === "ok");
    const rebindingFile = createRepoPath("hone-records/debt/rebinding.json");
    assert(rebindingFile.outcome === "ok");

    const documents = createRecordsDocuments({
      filed: [
        { file: rebindingFile.value, record: "rebinding in src/a.ts" },
        { file: loopsFile.value, record: "loops in src/b.ts" },
        { file: loopsFile.value, record: "loops in src/a.ts" },
      ],
    });

    expect(documents).toEqual([
      {
        file: "hone-records/debt/loop-keyword.json",
        version: 2,
        records: ["loops in src/b.ts", "loops in src/a.ts"],
      },
      { file: "hone-records/debt/rebinding.json", version: 2, records: ["rebinding in src/a.ts"] },
    ]);
  });

  it("orders documents by file in code-unit order, so an upper-case file sorts before a lower-case one", () => {
    const alphaFile = createRepoPath("hone-records/debt/alpha.json");
    assert(alphaFile.outcome === "ok");
    const zetaFile = createRepoPath("hone-records/debt/Zeta.json");
    assert(zetaFile.outcome === "ok");

    const documents = createRecordsDocuments({
      filed: [
        { file: alphaFile.value, record: "alpha" },
        { file: zetaFile.value, record: "Zeta" },
      ],
    });

    expect(documents).toEqual([
      { file: "hone-records/debt/Zeta.json", version: 2, records: ["Zeta"] },
      { file: "hone-records/debt/alpha.json", version: 2, records: ["alpha"] },
    ]);
  });
});
