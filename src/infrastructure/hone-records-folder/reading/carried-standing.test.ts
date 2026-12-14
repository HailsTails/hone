import { assert, describe, expect, it } from "vitest";

import type { RecordsAtBase } from "../../../domain/records/hone-records/hone-record.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { createCarriedDebtStanding, createCarriedStanding } from "./carried-standing.ts";

const FILE = "hone-records/authorised-locations/claimed-type.json";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const CARRIED = {
  kind: "authorised-location",
  clause: "CD-2#cast-expressions",
  file: "src/a.ts",
  reason: "Kept.",
};

const ENTRY = { answers: "claimed-type", file: "src/a.ts", carried: CARRIED };

describe("createCarriedStanding", () => {
  it("leaves a carried record unjudged for its base when the base revision is not measured", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const base: RecordsAtBase = { measured: "no", base: { state: "not-given" } };

    const standing = createCarriedStanding({
      base,
      file: file.value,
      entry: ENTRY,
      carried: CARRIED,
    });

    expect(standing).toEqual({
      outcome: "ok",
      value: { judgement: "unjudged", cause: "base-not-measured" },
    });
  });

  it("establishes a carried record the same file at the base revision holds word for word, whatever its keys' order", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const base: RecordsAtBase = {
      measured: "yes",
      documents: [
        {
          file: file.value,
          document: {
            version: 2,
            records: [{ carried: CARRIED, file: "src/a.ts", answers: "claimed-type" }],
          },
        },
      ],
      unmapped: [],
    };

    const standing = createCarriedStanding({
      base,
      file: file.value,
      entry: ENTRY,
      carried: CARRIED,
    });

    expect(standing).toEqual({ outcome: "ok", value: { judgement: "established" } });
  });

  it("refuses a carried record that only another file at the base revision holds", () => {
    const files = everyOk({ entries: [FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [file, debtFile] = files.value;
    const base: RecordsAtBase = {
      measured: "yes",
      documents: [
        {
          file: debtFile,
          document: { version: 2, records: [ENTRY] },
        },
      ],
      unmapped: [],
    };

    const standing = createCarriedStanding({ base, file, entry: ENTRY, carried: CARRIED });

    expect(standing).toEqual({
      outcome: "failed",
      error: [{ kind: "carried-changed-since-base" }],
    });
  });

  it("refuses a carried record when the base revision's file is not a records document", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const base: RecordsAtBase = {
      measured: "yes",
      documents: [{ file: file.value, document: { records: [ENTRY] } }],
      unmapped: [],
    };

    const standing = createCarriedStanding({
      base,
      file: file.value,
      entry: ENTRY,
      carried: CARRIED,
    });

    expect(standing).toEqual({
      outcome: "failed",
      error: [{ kind: "carried-changed-since-base" }],
    });
  });

  it("leaves a carried record unjudged for its base when its whole entry is one the base could not map and base holds nothing in its file", () => {
    const files = everyOk({ entries: [FILE, DEBT_FILE] as const, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const [file, debtFile] = files.value;
    const base: RecordsAtBase = {
      measured: "yes",
      documents: [
        {
          file: debtFile,
          document: { version: 2, records: [] },
        },
      ],
      unmapped: [{ ...CARRIED }],
    };

    const standing = createCarriedStanding({ base, file, entry: ENTRY, carried: CARRIED });

    expect(standing).toEqual({
      outcome: "ok",
      value: { judgement: "unjudged", cause: "base-entry-unmapped" },
    });
  });

  it("refuses a carried record whose entry differs in any field from the one the base could not map", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const base: RecordsAtBase = {
      measured: "yes",
      documents: [],
      unmapped: [{ ...CARRIED, reason: "Kept at base." }],
    };

    const standing = createCarriedStanding({
      base,
      file: file.value,
      entry: ENTRY,
      carried: CARRIED,
    });

    expect(standing).toEqual({
      outcome: "failed",
      error: [{ kind: "carried-changed-since-base" }],
    });
  });

  it("refuses a carried record matching an unmapped entry when base holds a document in the record's own file", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const base: RecordsAtBase = {
      measured: "yes",
      documents: [{ file: file.value, document: { version: 2, records: [] } }],
      unmapped: [CARRIED],
    };

    const standing = createCarriedStanding({
      base,
      file: file.value,
      entry: ENTRY,
      carried: CARRIED,
    });

    expect(standing).toEqual({
      outcome: "failed",
      error: [{ kind: "carried-changed-since-base" }],
    });
  });

  it("establishes a carve-out's debt carried at one check of its clause, since base holds its debt at every check of the clause", () => {
    const carveOut = {
      kind: "file-carve-out",
      clause: "CD-27#test-body-logic",
      file: "src/a.test.ts",
      reason: "legacy",
    };
    const debtFiles = everyOk({
      entries: ["hone-records/debt/loop-keyword.json", "hone-records/debt/rebinding.json"] as const,
      resolve: createRepoPath,
    });
    assert(debtFiles.outcome === "ok");
    const [loopDebt, rebindingDebt] = debtFiles.value;
    const base: RecordsAtBase = {
      measured: "yes",
      documents: [
        {
          file: loopDebt,
          document: {
            version: 2,
            records: [
              { answers: "loop-keyword#test-body", file: "src/a.test.ts", carried: carveOut },
            ],
          },
        },
        {
          file: rebindingDebt,
          document: {
            version: 2,
            records: [{ answers: "rebinding#test-body", file: "src/a.test.ts", carried: carveOut }],
          },
        },
      ],
      unmapped: [],
    };

    const standing = createCarriedStanding({
      base,
      file: loopDebt,
      entry: { answers: "loop-keyword#test-body", file: "src/a.test.ts", carried: carveOut },
      carried: carveOut,
    });

    expect(standing).toEqual({ outcome: "ok", value: { judgement: "established" } });
  });

  const carriedDebt = {
    kind: "file-carve-out",
    clause: "CD-2#cast-expressions",
    file: "src/a.ts",
    reason: "Kept.",
  };
  const debtEntry = {
    answers: "claimed-type#cast-expressions",
    file: "src/a.ts",
    carried: carriedDebt,
  };
  const countedDebt = { ...debtEntry, findings: 2 };
  const established = { outcome: "ok", value: { judgement: "established" } };
  const refused = { outcome: "failed", error: [{ kind: "carried-changed-since-base" }] };

  it.each([
    {
      description: "establishes carried debt whose missing count was filled",
      baseEntry: debtEntry,
      headEntry: countedDebt,
      expected: established,
    },
    {
      description: "establishes carried debt whose existing count was lowered",
      baseEntry: { ...debtEntry, findings: 3 },
      headEntry: countedDebt,
      expected: established,
    },
    {
      description:
        "establishes carried debt whose count was raised by the inline exceptions it holds",
      baseEntry: { ...debtEntry, findings: 1 },
      headEntry: { ...countedDebt, held: 1 },
      expected: established,
    },
    {
      description: "refuses carried debt when the base held count is invalid",
      baseEntry: { ...countedDebt, held: "one" },
      headEntry: { ...countedDebt, held: 1 },
      expected: refused,
    },
    {
      description: "refuses carried debt when the base count is invalid",
      baseEntry: { ...debtEntry, findings: "three" },
      headEntry: countedDebt,
      expected: refused,
    },
    {
      description: "refuses carried debt when the legacy entry changed",
      baseEntry: debtEntry,
      headEntry: { ...countedDebt, carried: { ...carriedDebt, reason: "Rewritten." } },
      expected: refused,
    },
  ])("$description", ({ baseEntry, headEntry, expected }) => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const base: RecordsAtBase = {
      measured: "yes",
      documents: [{ file: debtFile.value, document: { version: 2, records: [baseEntry] } }],
      unmapped: [],
    };

    const standing = createCarriedDebtStanding({
      base,
      file: debtFile.value,
      entry: headEntry,
      carried: headEntry.carried,
    });

    expect(standing).toEqual(expected);
  });
});
